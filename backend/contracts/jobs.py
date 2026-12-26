"""Background review jobs. The database is the queue, so there is no broker to run."""
from __future__ import annotations

import logging
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import connection, transaction
from django.utils import timezone

from reviews import engine
from contact.models import ContactMessage
from reviews.llm import BUSY_TRIES, BUSY_WAIT, PrivateModelError

from .extract import where
from .models import Contract, Document, Event, Finding, Review

logger = logging.getLogger(__name__)


def snapshot(contract: Contract) -> dict:
    return {
        'critical': contract.critical,
        'subcontracting': contract.subcontracting,
        'documents': [{'id': str(i), 'name': n, 'sha256': s}
                      for i, n, s in contract.documents.values_list('id', 'name', 'sha256')],
    }


def pack_info() -> dict:
    pack = engine.rulepack()
    return {k: pack[k] for k in ('id', 'version', 'name', 'legal_review')}


def claim_next() -> Review | None:
    """Take the oldest waiting job, including one whose worker has died."""
    # A running job checks in at least once per pair of model calls, each of which
    # may also wait for a busy model.
    stale = timezone.now() - timedelta(
        seconds=3 * settings.PRIVATE_LLM_TIMEOUT + 2 * BUSY_TRIES * BUSY_WAIT)
    with transaction.atomic():
        waiting = Review.objects.filter(status=Review.QUEUED) | Review.objects.filter(
            status=Review.RUNNING, heartbeat_at__lt=stale)
        waiting = waiting.order_by('created_at')
        if connection.features.has_select_for_update_skip_locked:
            waiting = waiting.select_for_update(skip_locked=True)
        review = waiting.first()
        if review:
            review.status, review.claim = Review.RUNNING, uuid.uuid4()
            review.heartbeat_at, review.progress = timezone.now(), 0
            review.save(update_fields=['status', 'claim', 'heartbeat_at', 'progress'])
        return review


def run(review: Review) -> None:
    # Every write checks the claim, so a job taken over by another worker, or
    # deleted with its contract, cannot be overwritten or brought back.
    mine = Review.objects.filter(pk=review.pk, claim=review.claim, status=Review.RUNNING)

    def fail(message: str):
        if mine.update(status=Review.FAILED, error=message, finished_at=timezone.now()):
            Event.log(review.contract.workspace, None, 'review.failed', contract=str(review.contract_id))

    order = [d['id'] for d in review.inputs['documents']]
    stored = {str(d.pk): d for d in Document.objects.filter(pk__in=order)}
    if len(stored) != len(order):
        return fail('A document was removed before the review ran.')
    documents = [stored[i] for i in order]
    try:
        result = engine.review_documents(
            [engine.Document(d.name, d.text) for d in documents],
            critical=review.inputs['critical'], subcontracting=review.inputs['subcontracting'],
            progress=lambda done, total: mine.update(
                progress=100 * done // total, heartbeat_at=timezone.now()),
        )
    except engine.ContractError as exc:
        return fail(str(exc))
    except PrivateModelError as exc:
        return fail(f'{exc} The contract was not sent to any other service.')
    except Exception:
        logger.exception('Review %s failed', review.pk)
        return fail('The review stopped because of an internal error.')
    rows = []
    for position, f in enumerate(result['findings']):
        n = f.pop('document')
        doc = None if n is None else documents[n]
        f['document_name'] = doc.name if doc else ''
        f['location'] = where(doc.text, doc.page_starts, f['quote_start']) if doc else ''
        rows.append(Finding(review=review, position=position, rule_id=f['rule_id'], document=doc, result=f))
    with transaction.atomic():
        if not mine.update(status=Review.DONE, progress=100, model=result['model'], finished_at=timezone.now()):
            return
        Finding.objects.bulk_create(rows)
        Event.log(review.contract.workspace, None, 'review.finished', contract=str(review.contract_id))


def purge_expired() -> int:
    ContactMessage.objects.filter(
        created_at__lt=timezone.now() - timedelta(days=settings.CONTACT_RETENTION_DAYS)).delete()
    return purge_contracts()


def purge_contracts() -> int:
    """Delete contracts past their deletion date, with all text and findings."""
    count = 0
    for contract in Contract.objects.filter(delete_on__lte=timezone.localdate()).select_related('workspace'):
        with transaction.atomic():
            Event.log(contract.workspace, None, 'contract.expired', contract=str(contract.pk))
            contract.delete()
        count += 1
    return count
