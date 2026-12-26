import hashlib
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import APIException, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from reviews.engine import GAP_SHARE, rulepack, rules_for, summarise
from reviews.llm import PrivateModelError, checked_base_url

from . import jobs, register, report
from .extract import ExtractError, extract
from .models import (Contract, Document, Event, Finding, Invite, Membership, RegisterEntry, Review,
                     Workspace)

CAN_VIEW = (Membership.OWNER, Membership.REVIEWER, Membership.VIEWER)
CAN_EDIT = (Membership.OWNER, Membership.REVIEWER)
OWNER_ONLY = (Membership.OWNER,)


class Conflict(APIException):
    status_code = status.HTTP_409_CONFLICT


def bad(message) -> Response:
    return Response({'detail': str(message)}, status=status.HTTP_400_BAD_REQUEST)


def allowed(request, workspace_id, roles):
    """The caller's workspace. Outsiders get 404, so they cannot tell it exists."""
    member = get_object_or_404(Membership.objects.select_related('workspace'),
                               workspace_id=workspace_id, user=request.user)
    if member.role not in roles:
        raise PermissionDenied('Your role does not allow this.')
    return member.workspace


def fetch(request, model, pk, path, roles):
    """Load an object through its workspace, so access cannot be forgotten."""
    obj = get_object_or_404(model.objects.filter(**{f'{path}__memberships__user': request.user}), pk=pk)
    workspace = obj
    for name in path.split('__'):
        workspace = getattr(workspace, name)
    allowed(request, workspace.pk, roles)
    return obj, workspace


# ── output shapes ──────────────────────────────────────────────────────────

def outdated(review) -> bool:
    return review.inputs != jobs.snapshot(review.contract)


def review_brief(review):
    return {'id': review.pk, 'status': review.status, 'progress': review.progress, 'error': review.error,
            'created_at': review.created_at}


def contract_brief(c, latest=None):
    data = {k: getattr(c, k) for k in ('id', 'vendor', 'title', 'reference', 'critical', 'subcontracting',
                                       'delete_on', 'created_at')}
    data['workspace'] = c.workspace_id
    data['review'] = None
    if latest:
        findings = list(latest.findings.all())
        data['review'] = {**review_brief(latest),
                          'summary': summarise([f.final for f in findings]) if findings else None,
                          'undecided': sum(f.decision is None for f in findings)}
    return data


def finding_out(f, clauses):
    return {'id': f.pk, 'document': f.document_id, 'result': f.result, 'decision': f.decision,
            'final': f.final, 'clause': clauses.get(f.rule_id, ''),
            'decided_by': f.decided_by.email if f.decided_by else None, 'decided_at': f.decided_at}


# ── workspaces ─────────────────────────────────────────────────────────────

class WorkspaceIn(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    retention_days = serializers.IntegerField(min_value=1, max_value=3650, required=False)


class Workspaces(APIView):
    def get(self, request):
        rows = request.user.memberships.select_related('workspace').order_by('workspace__name')
        return Response([{'id': m.workspace_id, 'name': m.workspace.name, 'role': m.role,
                          'retention_days': m.workspace.retention_days} for m in rows])

    def post(self, request):
        data = WorkspaceIn(data=request.data)
        data.is_valid(raise_exception=True)
        with transaction.atomic():
            workspace = Workspace.objects.create(**data.validated_data)
            Membership.objects.create(workspace=workspace, user=request.user, role=Membership.OWNER)
            Event.log(workspace, request.user, 'workspace.created')
        return Response({'id': workspace.pk}, status=201)


class WorkspaceDetail(APIView):
    def patch(self, request, pk):
        workspace = allowed(request, pk, OWNER_ONLY)
        data = WorkspaceIn(data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        for k, v in data.validated_data.items():
            setattr(workspace, k, v)
        workspace.save()
        Event.log(workspace, request.user, 'workspace.changed', fields=sorted(data.validated_data))
        return Response({'id': workspace.pk})


class Members(APIView):
    def get(self, request, pk):
        workspace = allowed(request, pk, CAN_VIEW)
        return Response([{'id': m.pk, 'email': m.user.email, 'role': m.role}
                         for m in workspace.memberships.select_related('user').order_by('user__email')])

    def post(self, request, pk):
        """Create a one-time invite code. The owner sends it to the person."""
        workspace = allowed(request, pk, OWNER_ONLY)
        role = request.data.get('role')
        if role not in dict(Membership.ROLES):
            return bad('Choose a role: owner, reviewer or viewer.')
        code = Invite.issue(workspace, role)
        Event.log(workspace, request.user, 'member.invited', role=role)
        return Response({'code': code}, status=201)


class MemberDetail(APIView):
    def delete(self, request, pk):
        member, workspace = fetch(request, Membership, pk, 'workspace', OWNER_ONLY)
        with transaction.atomic():
            owners = list(workspace.memberships.select_for_update().filter(role=Membership.OWNER))
            if member.role == Membership.OWNER and len(owners) == 1:
                raise Conflict('A workspace needs at least one owner.')
            Event.log(workspace, request.user, 'member.removed', email=member.user.email)
            member.delete()
        return Response(status=204)


class Join(APIView):
    throttle_scope = 'auth'

    def post(self, request):
        with transaction.atomic():
            if not Invite.redeem(str(request.data.get('code', '')), request.user):
                return bad('This invite code is not valid or has expired.')
        return Response(status=204)


class Events(APIView):
    def get(self, request, pk):
        workspace = allowed(request, pk, OWNER_ONLY)
        return Response([{'at': e.created_at, 'actor': e.actor.email if e.actor else 'System',
                          'action': e.action, 'detail': e.detail}
                         for e in workspace.events.select_related('actor')[:500]])


# ── contracts and documents ────────────────────────────────────────────────

class ContractIn(serializers.Serializer):
    vendor = serializers.CharField(max_length=200)
    title = serializers.CharField(max_length=200)
    reference = serializers.CharField(max_length=100, allow_blank=True, required=False)
    # Both decide which rules apply, so they are never guessed.
    critical = serializers.BooleanField()
    subcontracting = serializers.BooleanField()
    delete_on = serializers.DateField(required=False)

    def validate_delete_on(self, value):
        if value <= timezone.localdate():
            raise serializers.ValidationError('Choose a date in the future.')
        return value


class Contracts(APIView):
    def get(self, request, pk):
        workspace = allowed(request, pk, CAN_VIEW)
        rows = workspace.contracts.prefetch_related('reviews__findings')
        return Response([contract_brief(c, next(iter(c.reviews.all()), None)) for c in rows])

    def post(self, request, pk):
        workspace = allowed(request, pk, CAN_EDIT)
        data = ContractIn(data=request.data)
        data.is_valid(raise_exception=True)
        values = {'delete_on': timezone.localdate() + timedelta(days=workspace.retention_days),
                  **data.validated_data}
        contract = Contract.objects.create(workspace=workspace, **values)
        Event.log(workspace, request.user, 'contract.created', contract=str(contract.pk))
        return Response(contract_brief(contract), status=201)


class ContractDetail(APIView):
    def get(self, request, pk):
        c, workspace = fetch(request, Contract, pk, 'workspace', CAN_VIEW)
        entry = workspace.register.filter(reference=c.reference).first() if c.reference else None
        documents = list(c.documents.all())
        return Response({
            **contract_brief(c),
            'rules': len(rules_for(c.critical, c.subcontracting)),
            'documents': [{'id': d.pk, 'name': d.name, 'warnings': d.warnings,
                           'pages': len(d.page_starts) or None} for d in documents],
            'reviews': [review_brief(r) for r in c.reviews.all()],
            'register': register.compare(entry.data, [d.text for d in documents]) if entry and documents else None,
        })

    def patch(self, request, pk):
        c, workspace = fetch(request, Contract, pk, 'workspace', CAN_EDIT)
        data = ContractIn(data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        for k, v in data.validated_data.items():
            setattr(c, k, v)
        c.save()
        Event.log(workspace, request.user, 'contract.changed', contract=str(c.pk),
                  fields=sorted(data.validated_data))
        return Response(contract_brief(c))

    def delete(self, request, pk):
        c, workspace = fetch(request, Contract, pk, 'workspace', OWNER_ONLY)
        with transaction.atomic():
            Event.log(workspace, request.user, 'contract.deleted', contract=str(c.pk))
            c.delete()
        return Response(status=204)


class Documents(APIView):
    throttle_scope = 'upload'

    def post(self, request, pk):
        c, workspace = fetch(request, Contract, pk, 'workspace', CAN_EDIT)
        upload = request.FILES.get('file')
        if upload is None:
            return bad('Choose a file to upload.')
        if upload.size > settings.MAX_UPLOAD_BYTES:
            return bad(f'The file is larger than {settings.MAX_UPLOAD_BYTES // 1024 // 1024} MB.')
        body = upload.read()
        try:
            out = extract(upload.name, body)
        except ExtractError as exc:
            return bad(exc)
        digest = hashlib.sha256(body).hexdigest()
        if c.documents.filter(sha256=digest).exists():
            raise Conflict('This file is already part of the contract.')
        d = Document.objects.create(contract=c, name=upload.name[-200:], sha256=digest, text=out.text,
                                    page_starts=out.page_starts, warnings=out.warnings)
        Event.log(workspace, request.user, 'document.added', contract=str(c.pk), sha256=digest)
        return Response({'id': d.pk, 'warnings': d.warnings}, status=201)


class DocumentDetail(APIView):
    def get(self, request, pk):
        d, _ = fetch(request, Document, pk, 'contract__workspace', CAN_VIEW)
        return Response({'id': d.pk, 'name': d.name, 'text': d.text})

    def delete(self, request, pk):
        d, workspace = fetch(request, Document, pk, 'contract__workspace', CAN_EDIT)
        if d.contract.reviews.filter(status__in=Review.ACTIVE).exists():
            raise Conflict('Wait for the running review to finish.')
        with transaction.atomic():
            Event.log(workspace, request.user, 'document.deleted', contract=str(d.contract_id), sha256=d.sha256)
            d.delete()
        return Response(status=204)


# ── reviews ────────────────────────────────────────────────────────────────

class Reviews(APIView):
    throttle_scope = 'review'

    def post(self, request, pk):
        c, workspace = fetch(request, Contract, pk, 'workspace', CAN_EDIT)
        inputs = jobs.snapshot(c)
        if not inputs['documents']:
            return bad('Upload the contract first.')
        try:
            checked_base_url()  # Say so now, rather than after a wait in the queue.
        except PrivateModelError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        try:
            with transaction.atomic():
                review = Review.objects.create(contract=c, inputs=inputs, rulepack=jobs.pack_info())
        except IntegrityError:
            raise Conflict('A review of this contract is already running.')
        Event.log(workspace, request.user, 'review.requested', contract=str(c.pk))
        return Response(review_brief(review), status=202)


class ReviewDetail(APIView):
    def get(self, request, pk):
        r, _ = fetch(request, Review, pk, 'contract__workspace', CAN_VIEW)
        findings = list(r.findings.select_related('decided_by'))
        same_pack = rulepack()['version'] == r.rulepack['version']
        clauses = {x['id']: x.get('clause', '') for x in rulepack()['rules']} if same_pack else {}
        return Response({**review_brief(r), 'contract': r.contract_id, 'outdated': outdated(r),
                         'rulepack': r.rulepack, 'model': r.model,
                         'summary': summarise([f.final for f in findings]) if findings else None,
                         'findings': [finding_out(f, clauses) for f in findings]})


class ReviewReport(APIView):
    def get(self, request, pk):
        r, workspace = fetch(request, Review, pk, 'contract__workspace', CAN_VIEW)
        if r.status != Review.DONE:
            raise Conflict('The review is not finished.')
        body = report.render(r, outdated(r))
        Event.log(workspace, request.user, 'report.downloaded', contract=str(r.contract_id))
        return HttpResponse(body, headers={
            'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Content-Disposition': 'attachment; filename="dora-contract-review.docx"'})


class DecisionIn(serializers.Serializer):
    status = serializers.ChoiceField(choices=list(GAP_SHARE))
    gap = serializers.CharField(allow_blank=True, max_length=5000, default='')
    fix = serializers.CharField(allow_blank=True, max_length=5000, default='')
    comment = serializers.CharField(allow_blank=True, max_length=5000, default='')


class Decision(APIView):
    """A person confirms or changes one finding. The model's answer is kept."""

    def post(self, request, pk):
        f, workspace = fetch(request, Finding, pk, 'review__contract__workspace', CAN_EDIT)
        data = DecisionIn(data=request.data)
        data.is_valid(raise_exception=True)
        d = data.validated_data
        changed = [k for k in ('status', 'gap', 'fix') if d[k] != f.result[k]]
        if 'status' in changed and not d['comment']:
            return bad('Explain why you changed the result.')
        f.decision, f.decided_by, f.decided_at = d, request.user, timezone.now()
        f.save(update_fields=['decision', 'decided_by', 'decided_at'])
        Event.log(workspace, request.user, 'finding.changed' if changed else 'finding.accepted',
                  contract=str(f.review.contract_id), rule=f.rule_id, status=d['status'],
                  model_status=f.result['status'])
        return Response(finding_out(f, {}))


# ── register ───────────────────────────────────────────────────────────────

class Register(APIView):
    throttle_scope = 'upload'

    def get(self, request, pk):
        workspace = allowed(request, pk, CAN_VIEW)
        entries = list(workspace.register.all())
        contracts = {c.reference: c for c in workspace.contracts.prefetch_related('documents') if c.reference}
        rows = []
        for e in entries:
            c = contracts.get(e.reference)
            texts = [d.text for d in c.documents.all()] if c else []
            rows.append({'reference': e.reference, 'provider': e.data['provider_name'],
                         'contract': c.pk if c else None,
                         'checks': register.compare(e.data, texts) if texts else None})
        known = {e.reference for e in entries}
        missing = [{'id': c.pk, 'vendor': c.vendor, 'title': c.title, 'reference': c.reference}
                   for c in workspace.contracts.all() if c.reference not in known] if entries else []
        return Response({'columns': register.COLUMNS, 'rows': rows, 'not_in_register': missing})

    def post(self, request, pk):
        workspace = allowed(request, pk, CAN_EDIT)
        upload = request.FILES.get('file')
        if upload is None:
            return bad('Choose a file to upload.')
        try:
            rows = register.parse(upload.read())
        except register.RegisterError as exc:
            return bad(exc)
        with transaction.atomic():
            workspace.register.all().delete()
            RegisterEntry.objects.bulk_create(
                RegisterEntry(workspace=workspace, reference=r['contract_reference'], data=r) for r in rows)
            Event.log(workspace, request.user, 'register.imported', rows=len(rows))
        return Response({'rows': len(rows)}, status=201)
