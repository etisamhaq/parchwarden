import json
from datetime import timedelta
from pathlib import Path

import pytest
from django.conf import settings
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from contact.models import ContactMessage
from contracts import jobs

PASSWORD = 'a-long-unusual-phrase'
FORM = {'name': 'Ada', 'email': 'ada@example.com', 'company': 'Examplepay', 'message': 'We have 12 contracts.'}


def register(email, **extra):
    c = APIClient()
    r = c.post('/api/auth/register/', {'email': email, 'password': PASSWORD, **extra}, format='json')
    c.credentials(HTTP_AUTHORIZATION=f'Bearer {r.json()["access"]}')
    return c


def test_only_the_server_owner_reads_messages(db):
    owner = register('owner@example.com')
    assert owner.get('/api/auth/me/').json() == {'email': 'owner@example.com', 'runs_server': True}
    assert APIClient().post('/api/contact/', FORM, format='json').status_code == 204
    message = owner.get('/api/messages/').json()[0]
    assert {k: message[k] for k in FORM} == FORM
    with connection.cursor() as cur:
        cur.execute('select data from contact_contactmessage')
        assert 'ada@example.com' not in str(cur.fetchone()[0])

    other = APIClient()
    other.force_authenticate(User.objects.create_user('other@example.com', PASSWORD))
    for c, code in ((other, 403), (APIClient(), 401)):
        assert c.get('/api/messages/').status_code == code
        assert c.delete(f'/api/messages/{message["id"]}/').status_code == code
    assert owner.delete(f'/api/messages/{message["id"]}/').status_code == 204
    assert not ContactMessage.objects.exists()


def test_bad_and_automated_messages_are_not_stored(db):
    c = APIClient()
    assert c.post('/api/contact/', {**FORM, 'email': 'nope'}, format='json').status_code == 400
    assert c.post('/api/contact/', {**FORM, 'message': 'x' * 4001}, format='json').status_code == 400
    assert c.post('/api/contact/', {**FORM, 'website': 'http://spam'}, format='json').status_code == 204
    assert not ContactMessage.objects.exists()


def test_old_messages_are_deleted(db):
    old, new = (ContactMessage.objects.create(data=FORM) for _ in range(2))
    ContactMessage.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=181))
    jobs.purge_expired()
    assert list(ContactMessage.objects.all()) == [new]


def test_changing_the_password_ends_other_sessions(db):
    here = register('owner@example.com')
    login = lambda pw: APIClient().post('/api/auth/login/', {'email': 'owner@example.com', 'password': pw}, format='json')
    there = APIClient()
    there.credentials(HTTP_AUTHORIZATION=f'Bearer {login(PASSWORD).json()["access"]}')
    change = lambda current, new: here.post('/api/auth/password/', {'current': current, 'new': new}, format='json')
    assert change('wrong', 'another-long-phrase').status_code == 400
    assert change(PASSWORD, '123').status_code == 400
    fresh = change(PASSWORD, 'another-long-phrase')
    assert fresh.status_code == 200
    assert there.get('/api/auth/me/').status_code == 401
    here.credentials(HTTP_AUTHORIZATION=f'Bearer {fresh.json()["access"]}')
    assert here.get('/api/auth/me/').status_code == 200
    assert login(PASSWORD).status_code == 401 and login('another-long-phrase').status_code == 200


def test_website_shows_the_current_rules():
    """The public rules page has its own copy, made by scripts/sync-rules.py."""
    site = Path(settings.BASE_DIR).parent / 'frontend' / 'src' / 'site' / 'rules.json'
    if not site.exists():
        pytest.skip('the frontend is not here')
    pack = json.loads((Path(settings.BASE_DIR) / 'reviews' / 'rulepacks' / 'dora.json').read_text())
    keys = ('id', 'title', 'reference', 'applies_to', 'severity', 'requirement', 'clause')
    assert json.loads(site.read_text()) == {
        'version': pack['version'], 'rules': [{k: r[k] for k in keys} for r in pack['rules']]}
