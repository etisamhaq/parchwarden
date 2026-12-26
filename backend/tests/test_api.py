import io
from datetime import timedelta
from unittest import mock

import docx
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from contracts import jobs
from contracts.management.commands.evaluate import score
from contracts.models import Contract, Document, Event, Finding, Membership, RegisterEntry, Review, Workspace
from contracts.register import RegisterError, _amounts, compare, parse

from .conftest import answers

pytestmark = pytest.mark.django_db
TEXT = ('4.1 The Customer may audit the Provider once per year.\n7.1 The annual fee of Northfield B.V. is '
        'EUR 120.000,00.\n9.2 Either party may terminate this Agreement on ninety days notice.\n')
QUOTE = 'Either party may terminate this Agreement on ninety days notice.'
PASSWORD = 'a-long-unusual-phrase'


def client_for(email):
    c = APIClient()
    c.user = User.objects.create_user(email, PASSWORD)
    c.force_authenticate(c.user)
    return c


def add(client, contract, text=TEXT, name='main.txt'):
    return client.post(f'/api/contracts/{contract}/documents/', {'file': SimpleUploadedFile(name, text.encode())})


@pytest.fixture
def owner():
    return client_for('owner@example.com')


@pytest.fixture
def ws(owner):
    return owner.post('/api/workspaces/', {'name': 'Client A'}, format='json').json()['id']


@pytest.fixture
def contract(owner, ws):
    pk = owner.post(f'/api/workspaces/{ws}/contracts/', {
        'vendor': 'Northfield', 'title': 'Hosting', 'reference': 'C-1',
        'critical': False, 'subcontracting': False}, format='json').json()['id']
    assert add(owner, pk).status_code == 201
    return pk


@pytest.fixture
def done(owner, contract, server):
    server.replies = answers(termination={'status': 'met', 'quote': QUOTE, 'gap': '', 'fix': ''},
                             training={'status': 'met', 'quote': 'this was never in the contract'})
    pk = owner.post(f'/api/contracts/{contract}/reviews/').json()['id']
    call_command('run_worker', once=True)
    return pk


# ── accounts ───────────────────────────────────────────────────────────────

def test_only_the_first_account_is_open(owner, ws):
    User.objects.all().delete()
    c = APIClient()
    creds = {'email': 'First@Example.com', 'password': PASSWORD}
    assert c.post('/api/auth/register/', creds, format='json').status_code == 201
    second = {'email': 'second@example.com', 'password': PASSWORD}
    assert c.post('/api/auth/register/', second, format='json').status_code == 403
    assert User.objects.count() == 1
    token = c.post('/api/auth/login/', creds, format='json').json()['access']
    c.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
    space = c.post('/api/workspaces/', {'name': 'X'}, format='json').json()['id']
    code = c.post(f'/api/workspaces/{space}/members/', {'role': 'viewer'}, format='json').json()['code']
    c.credentials()
    assert c.post('/api/auth/register/', {**second, 'invite': code}, format='json').status_code == 201
    third = {'email': 'third@example.com', 'password': PASSWORD, 'invite': code}
    assert c.post('/api/auth/register/', third, format='json').status_code == 403  # one use only
    assert Membership.objects.get(user__email='second@example.com').role == 'viewer'


def test_setup_code_guards_the_first_account(db, settings):
    settings.SETUP_CODE = 'the-setup-code'
    c, creds = APIClient(), {'email': 'first@example.com', 'password': PASSWORD}
    for code in ('', 'wrong', 'é'):
        assert c.post('/api/auth/register/', {**creds, 'invite': code}, format='json').status_code == 403
    assert c.post('/api/auth/register/', {**creds, 'invite': 'the-setup-code'}, format='json').status_code == 201
    second = {**creds, 'email': 'second@example.com', 'invite': 'the-setup-code'}
    assert c.post('/api/auth/register/', second, format='json').status_code == 403  # first account only


def test_existing_user_joins_and_last_owner_stays(owner, ws):
    code = owner.post(f'/api/workspaces/{ws}/members/', {'role': 'reviewer'}, format='json').json()['code']
    other = client_for('other@example.com')
    assert other.post('/api/join/', {'code': 'nope'}, format='json').status_code == 400
    assert other.post('/api/join/', {'code': code}, format='json').status_code == 204
    me = Membership.objects.get(user=owner.user)
    assert owner.delete(f'/api/members/{me.pk}/').status_code == 409


# ── access ─────────────────────────────────────────────────────────────────

def test_other_workspaces_are_invisible(owner, ws, contract, done):
    stranger = client_for('stranger@example.com')
    stranger.post('/api/workspaces/', {'name': 'B'}, format='json')
    doc, finding = Document.objects.get().pk, Finding.objects.first().pk
    member = Membership.objects.get(user=owner.user).pk
    for method, url in [
        ('get', f'/api/workspaces/{ws}/contracts/'), ('post', f'/api/workspaces/{ws}/contracts/'),
        ('patch', f'/api/workspaces/{ws}/'), ('get', f'/api/workspaces/{ws}/members/'),
        ('post', f'/api/workspaces/{ws}/members/'), ('get', f'/api/workspaces/{ws}/events/'),
        ('get', f'/api/workspaces/{ws}/register/'), ('post', f'/api/workspaces/{ws}/register/'),
        ('get', f'/api/contracts/{contract}/'), ('patch', f'/api/contracts/{contract}/'),
        ('delete', f'/api/contracts/{contract}/'), ('post', f'/api/contracts/{contract}/documents/'),
        ('post', f'/api/contracts/{contract}/reviews/'), ('get', f'/api/documents/{doc}/'),
        ('delete', f'/api/documents/{doc}/'), ('get', f'/api/reviews/{done}/'),
        ('get', f'/api/reviews/{done}/report/'), ('post', f'/api/findings/{finding}/decision/'),
        ('delete', f'/api/members/{member}/'),
    ]:
        assert getattr(stranger, method)(url).status_code == 404, (method, url)
        assert getattr(APIClient(), method)(url).status_code == 401, (method, url)
    assert Contract.objects.count() == 1


def test_viewer_can_read_but_not_change(ws, contract, done):
    viewer = client_for('viewer@example.com')
    Membership.objects.create(workspace_id=ws, user=viewer.user, role='viewer')
    finding = Finding.objects.first().pk
    assert viewer.get(f'/api/reviews/{done}/').status_code == 200
    for method, url in [('delete', f'/api/contracts/{contract}/'), ('post', f'/api/contracts/{contract}/reviews/'),
                        ('post', f'/api/findings/{finding}/decision/'), ('post', f'/api/workspaces/{ws}/register/'),
                        ('get', f'/api/workspaces/{ws}/events/')]:
        assert getattr(viewer, method)(url).status_code == 403, url


# ── storage ────────────────────────────────────────────────────────────────

def test_contract_text_is_encrypted_in_the_database(owner, ws, done):
    call = SimpleUploadedFile('r.csv', b'contract_reference,provider_name\nC-1,Northfield B.V.\n')
    owner.post(f'/api/workspaces/{ws}/register/', {'file': call})
    with connection.cursor() as cur:
        dump = ''
        for table in connection.introspection.table_names():
            cur.execute(f'SELECT * FROM "{table}"')
            dump += repr(cur.fetchall())
    assert 'ninety days' not in dump and 'Northfield B.V.' not in dump
    assert 'ninety days' in Document.objects.get().text


def test_key_rotation(done, settings):
    from cryptography.fernet import Fernet
    settings.DATA_ENCRYPTION_KEYS = [Fernet.generate_key().decode(), *settings.DATA_ENCRYPTION_KEYS]
    assert 'ninety days' in Document.objects.get().text


def test_expired_contract_is_fully_deleted(contract, done):
    Contract.objects.update(delete_on=timezone.localdate())
    assert jobs.purge_expired() == 1
    assert not Document.objects.exists() and not Finding.objects.exists() and not Review.objects.exists()
    assert Event.objects.filter(action='contract.expired').exists()


# ── reviews ────────────────────────────────────────────────────────────────

def test_review_findings_and_outdated_flag(owner, contract, done):
    r = owner.get(f'/api/reviews/{done}/').json()
    by_rule = {f['result']['rule_id']: f['result'] for f in r['findings']}
    assert r['status'] == 'done' and not r['outdated'] and len(r['findings']) == 9
    assert by_rule['termination']['location'] == 'clause 9.2'
    assert by_rule['training']['status'] == 'could_not_assess'
    add(owner, contract, 'Amendment. ' + TEXT, 'amendment.txt')
    assert owner.get(f'/api/reviews/{done}/').json()['outdated']


def test_one_review_at_a_time_and_documents_are_locked(owner, contract, server):
    assert owner.post(f'/api/contracts/{contract}/reviews/').status_code == 202
    assert owner.post(f'/api/contracts/{contract}/reviews/').status_code == 409
    assert owner.delete(f'/api/documents/{Document.objects.get().pk}/').status_code == 409


def test_failed_model_gives_a_failed_review(owner, contract, server):
    server.status = 500
    pk = owner.post(f'/api/contracts/{contract}/reviews/').json()['id']
    call_command('run_worker', once=True)
    r = owner.get(f'/api/reviews/{pk}/').json()
    assert r['status'] == 'failed' and 'not sent to any other service' in r['error'] and r['findings'] == []


def test_public_model_address_is_refused_before_queueing(owner, contract, settings):
    settings.PRIVATE_LLM_BASE_URL = 'https://8.8.8.8/v1'
    assert owner.post(f'/api/contracts/{contract}/reviews/').status_code == 503
    assert not Review.objects.exists()


def test_abandoned_job_is_retaken_and_the_old_worker_cannot_write(owner, contract, server):
    owner.post(f'/api/contracts/{contract}/reviews/')
    old = jobs.claim_next()
    assert jobs.claim_next() is None
    Review.objects.update(heartbeat_at=timezone.now() - timedelta(days=1))
    new = jobs.claim_next()
    assert new.pk == old.pk and new.claim != old.claim
    server.replies = answers()
    jobs.run(old)
    assert not Finding.objects.exists() and Review.objects.get().status == 'running'
    server.replies = answers()
    jobs.run(new)
    assert Finding.objects.count() == 9 and Review.objects.get().status == 'done'


def test_contract_deleted_during_review(owner, contract, server):
    owner.post(f'/api/contracts/{contract}/reviews/')
    review = jobs.claim_next()
    real = jobs.engine.review_documents

    def slow(*a, **k):
        out = real(*a, **k)
        Contract.objects.all().delete()
        return out
    with mock.patch.object(jobs.engine, 'review_documents', slow):
        jobs.run(review)
    assert not Finding.objects.exists()


def test_decisions_keep_the_models_answer(owner, done):
    f = Finding.objects.get(rule_id='training')
    url = f'/api/findings/{f.pk}/decision/'
    assert owner.post(url, {'status': 'could_not_assess'}, format='json').status_code == 400
    assert owner.post(url, {'status': 'missing', 'gap': 'None'}, format='json').status_code == 400  # needs a reason
    res = owner.post(url, {'status': 'missing', 'gap': 'None', 'comment': 'Read it'}, format='json')
    assert res.status_code == 200 and res.json()['final']['status'] == 'missing'
    f.refresh_from_db()
    assert f.result['status'] == 'could_not_assess'
    event = Event.objects.get(action='finding.changed')
    assert event.actor == owner.user and event.detail['model_status'] == 'could_not_assess'


def test_word_report(owner, contract, done):
    f = Finding.objects.get(rule_id='training')
    owner.post(f'/api/findings/{f.pk}/decision/',
               {'status': 'missing', 'comment': 'Checked \x0b by hand'}, format='json')
    res = owner.get(f'/api/reviews/{done}/report/')
    text = '\n'.join(p.text for p in docx.Document(io.BytesIO(res.content)).paragraphs)
    assert 'a lawyer has not approved' in text and 'confirmed 1 of 9 findings' in text
    assert QUOTE in text and 'clause 9.2' in text and 'owner@example.com' in text
    assert 'Draft wording, not approved' in text and 'SHA-256' in text


# ── register ───────────────────────────────────────────────────────────────

def test_register_import_and_comparison(owner, ws, contract):
    csv = ('\ufeffcontract_reference;provider_name;subcontractors;annual_value;currency\n'
           'C-1;Northfield B.V.;Hidden Sub Ltd;120000.00;EUR\nC-2;Elsewhere;;;\n')
    up = lambda: SimpleUploadedFile('r.csv', csv.encode())  # noqa: E731
    assert owner.post(f'/api/workspaces/{ws}/register/', {'file': up()}).json() == {'rows': 2}
    assert owner.post(f'/api/workspaces/{ws}/register/', {'file': up()}).status_code == 201  # replaces
    assert RegisterEntry.objects.count() == 2
    rows = {r['reference']: r for r in owner.get(f'/api/workspaces/{ws}/register/').json()['rows']}
    assert {c['field']: c['found'] for c in rows['C-1']['checks']} == {
        'Provider': True, 'Subcontractor': False, 'Annual value': True}
    assert rows['C-2']['contract'] is None


def test_register_errors_and_matching():
    for bad in (b'provider_name\nX\n', b'contract_reference,provider_name\n', b'\xff\xfe',
                b'contract_reference,provider_name\nA,X\nA,Y\n',
                b'contract_reference,provider_name,annual_value\nA,X,"1,000"\n'):
        with pytest.raises(RegisterError):
            parse(bad)
    entry = parse(b'contract_reference,provider_name\nA,AWS\n')[0]
    assert not compare(entry, ['under the laws of Ireland'])[0]['found']
    assert compare(entry, ['provided by AWS, Inc.'])[0]['found']
    found = {str(n) for n in _amounts('EUR 1,250.50 or 1.250,50, or 12 000')}
    assert {'1250.50', '12000'} <= found


def test_accuracy_score():
    got = score({'a': 'missing', 'b': 'missing', 'c': 'met', 'd': 'partial'},
                {'a': 'partial', 'b': 'met', 'c': 'missing', 'd': 'could_not_assess'})
    assert got == {'rules': 4, 'gaps': 3, 'gaps_found': 1, 'gaps_called_covered': 1, 'false_alarms': 1,
                   'check_by_hand': 1, 'exact': 0}


def test_workspace_retention_sets_the_deletion_date(owner, ws):
    Workspace.objects.update(retention_days=10)
    c = owner.post(f'/api/workspaces/{ws}/contracts/', {
        'vendor': 'V', 'title': 'T', 'critical': True, 'subcontracting': True}, format='json').json()
    assert c['delete_on'] == str(timezone.localdate() + timedelta(days=10))


def test_sign_in_limit_ignores_faked_addresses(db, monkeypatch):
    from django.core.cache import cache
    from rest_framework.settings import api_settings
    from rest_framework.throttling import ScopedRateThrottle
    monkeypatch.setattr(ScopedRateThrottle, 'THROTTLE_RATES', {'auth': '3/hour'})
    monkeypatch.setattr(api_settings, 'NUM_PROXIES', 2, raising=False)
    cache.clear()

    def attempt(forwarded):
        return APIClient().get('/api/auth/login/', HTTP_X_FORWARDED_FOR=forwarded).status_code
    try:
        # Whatever the visitor sends first, only the entries added by our proxies count.
        assert [attempt(f'203.0.113.{i}, 198.51.100.7, 10.0.0.{i}') for i in range(4)] == [405, 405, 405, 429]
        assert attempt('198.51.100.8, 10.0.0.1') == 405
    finally:
        cache.clear()
