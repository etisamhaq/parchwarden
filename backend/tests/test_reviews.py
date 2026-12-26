import json

import pytest

from reviews import engine, llm
from reviews.quotes import locate

from .conftest import answers

CONTRACT = (
    'Services Agreement. 4.1 The Customer may audit the Provider\u2019s  premises\n'
    'on thirty days written notice. 9.2 Either party may terminate this Agreement '
    'on ninety days notice.'
)
QUOTE = "The Customer may audit the Provider's premises on thirty days written notice."


def review(text=None, critical=False, **kwargs):
    return engine.review_documents([engine.Document('Main', CONTRACT if text is None else text)],
                                   critical=critical, **kwargs)


def by_id(result):
    return {f['rule_id']: f for f in result['findings']}


# ── the contract goes to the private model or nowhere ──────────────────────

@pytest.mark.parametrize('url', ['https://8.8.8.8/v1', 'http://[2001:4860:4860::8888]/v1', '', 'ftp://127.0.0.1/v1'])
def test_public_or_invalid_endpoint_is_refused(settings, monkeypatch, url):
    settings.PRIVATE_LLM_BASE_URL = url
    monkeypatch.setattr(llm.httpx, 'Client', lambda **k: pytest.fail('a connection was attempted'))
    with pytest.raises(llm.PrivateModelError):
        review(critical=False)


def test_name_with_any_public_address_is_refused(settings, monkeypatch):
    settings.PRIVATE_LLM_BASE_URL = 'http://model.internal/v1'
    monkeypatch.setattr(llm.socket, 'getaddrinfo',
                        lambda *a: [(0, 0, 0, '', ('10.0.0.5', 80)), (0, 0, 0, '', ('8.8.8.8', 80))])
    with pytest.raises(llm.PrivateModelError):
        llm.checked_base_url()


def test_trusted_public_host_needs_https(settings):
    settings.PRIVATE_LLM_TRUSTED_HOSTS = ['gpu.example.com']
    settings.PRIVATE_LLM_BASE_URL = 'http://gpu.example.com/v1'
    with pytest.raises(llm.PrivateModelError):
        llm.checked_base_url()
    settings.PRIVATE_LLM_BASE_URL = 'https://gpu.example.com/v1'
    assert llm.checked_base_url() == 'https://gpu.example.com/v1'


def test_redirect_is_not_followed(server, decoy):
    server.status, server.headers = 307, {'Location': f'{decoy.url}/chat/completions'}
    with pytest.raises(llm.PrivateModelError):
        review(critical=False)
    assert server.requests and not decoy.requests


def test_proxy_settings_are_ignored(server, decoy, monkeypatch):
    for name in ('HTTP_PROXY', 'http_proxy', 'ALL_PROXY', 'all_proxy'):
        monkeypatch.setenv(name, decoy.url.removesuffix('/v1'))
    monkeypatch.delenv('NO_PROXY', raising=False)
    monkeypatch.delenv('no_proxy', raising=False)
    server.replies = answers()
    review(critical=False)
    assert server.requests and not decoy.requests


# ── honest results ─────────────────────────────────────────────────────────

def test_skipped_rules_are_retried_then_marked_not_assessed(server):
    result = review(critical=False)  # server only ever says []
    assert len(server.requests) == 4  # two batches, each retried once
    assert {f['status'] for f in result['findings']} == {'could_not_assess'}
    assert result['summary']['gap_score'] is None
    assert result['summary']['complete'] is False


def test_retry_asks_only_for_the_skipped_rule(server):
    first, second = answers()
    items = json.loads(first)
    server.replies = [json.dumps(items[1:]), json.dumps(items[:1]), second]
    result = review(critical=False)
    retry = server.requests[1]['messages'][1]['content']
    assert items[0]['rule_id'] in retry and items[1]['rule_id'] not in retry
    assert result['summary']['complete'] is True


def test_invented_quote_is_discarded(server):
    server.replies = answers(termination={'status': 'met', 'quote': 'The Customer may leave whenever it likes.'})
    f = by_id(review(critical=False))['termination']
    assert f['status'] == 'could_not_assess' and f['quote'] == ''


def test_verified_quote_shows_the_contracts_own_words(server):
    server.replies = answers(critical=True, audit_rights={'status': 'partial', 'quote': QUOTE, 'gap': 'No regulator access'})
    f = by_id(review(critical=True))['audit-rights']
    assert f['status'] == 'partial'
    assert f['quote'] == CONTRACT[f['quote_start']:f['quote_end']]
    assert f['quote'].startswith('The Customer may audit') and '\u2019' in f['quote']


def test_unassessed_rules_do_not_change_the_score(server):
    server.replies = answers(termination={'status': 'met', 'quote': 'nowhere to be found in this text'})
    assert review(critical=False)['summary']['gap_score'] == 100


def test_long_contract_is_refused_not_cut(server, settings):
    settings.MAX_CONTRACT_CHARS = 50
    with pytest.raises(engine.ContractError):
        review(critical=False)
    assert not server.requests


def test_whole_contract_reaches_the_model(server):
    text = 'x ' * 25_000 + 'LAST-CLAUSE'
    review(text, critical=False)
    assert all('LAST-CLAUSE' in r['messages'][1]['content'] for r in server.requests)


def test_short_quotes_prove_nothing():
    assert locate('Agreement', CONTRACT) is None


# ── rule pack ──────────────────────────────────────────────────────

def test_rulepack_is_well_formed():
    rules = engine.rulepack()['rules']
    assert len({r['id'] for r in rules}) == len(rules) == 32
    assert all(r['severity'] in engine.SEVERITY_WEIGHT for r in rules)
    assert len(engine.rules_for(False)) == 9 and len(engine.rules_for(True)) == 18
    assert len(engine.rules_for(True, True)) == 32
    assert len(engine.rules_for(False, True)) == 9  # subcontracting rules are for critical services
    assert all(r['clause'] for r in rules)


def test_server_that_shortens_the_contract_is_caught(server):
    server.usage = {'prompt_tokens': 200}
    with pytest.raises(llm.PrivateModelError, match='only part'):
        review('The Provider shall deliver the services. ' * 500)


def test_quote_must_sit_inside_one_document(server):
    docs = [engine.Document('Main', 'The Provider shall keep the data'),
            engine.Document('Amendment', 'in Amsterdam and nowhere else')]
    joined = 'The Provider shall keep the data in Amsterdam and nowhere else'
    server.replies = answers(locations={'status': 'met', 'quote': joined})
    assert by_id(engine.review_documents(docs, critical=False))['locations']['status'] == 'could_not_assess'


def test_quote_is_traced_to_the_latest_document(server):
    line = 'The notice period is ninety days in total.'
    docs = [engine.Document('Main', line), engine.Document('Amendment', 'Restated. ' + line)]
    server.replies = answers(termination={'status': 'met', 'quote': line})
    f = by_id(engine.review_documents(docs, critical=False))['termination']
    assert (f['document'], f['quote_start']) == (1, 10)


def test_unverifiable_quote_gets_one_more_chance(server):
    first, second = answers(service_description={'status': 'met', 'quote': 'an invented passage of the contract'})
    fixed = json.dumps([{'rule_id': 'service-description', 'status': 'partial', 'quote': QUOTE}])
    server.replies = [first, fixed, second]
    result = review(critical=False)
    assert len(server.requests) == 3 and 'earlier answer' in server.requests[1]['messages'][1]['content']
    assert by_id(result)['service-description']['status'] == 'partial'
    assert [f['rule_id'] for f in result['findings']] == [r['id'] for r in engine.rules_for(False)]


def test_cloud_test_host_must_match_and_use_https(settings):
    settings.CLOUD_TEST_HOST = 'api.groq.com'
    settings.PRIVATE_LLM_BASE_URL = 'https://api.groq.com/openai/v1'
    assert llm.checked_base_url() == 'https://api.groq.com/openai/v1'
    settings.PRIVATE_LLM_BASE_URL = 'http://api.groq.com/openai/v1'
    with pytest.raises(llm.PrivateModelError, match='HTTPS'):
        llm.checked_base_url()


def test_cloud_test_mode_is_announced(client, settings):
    assert client.get('/api/server/').json() == {'cloud_test_host': ''}
    settings.CLOUD_TEST_HOST = 'api.groq.com'
    assert client.get('/api/server/').json() == {'cloud_test_host': 'api.groq.com'}


def test_busy_model_is_asked_again(server, settings, monkeypatch):
    waits = []
    monkeypatch.setattr(llm.time, 'sleep', waits.append)
    settings.PRIVATE_LLM_REASONING_EFFORT = 'low'
    server.headers, server.statuses, server.replies = {'Retry-After': '7'}, [429, 429], answers()
    assert review()['summary']['complete']
    assert waits == [7.0, 7.0]
    assert server.requests[0]['reasoning_effort'] == 'low'


@pytest.mark.parametrize('after, tries', [('7', llm.BUSY_TRIES), ('3600', 1)])
def test_model_limit_is_reported(server, monkeypatch, after, tries):
    monkeypatch.setattr(llm.time, 'sleep', lambda s: None)
    server.status, server.headers = 429, {'Retry-After': after}
    with pytest.raises(llm.PrivateModelError, match='usage limit'):
        review()
    assert len(server.requests) == tries


@pytest.mark.parametrize('status, message', [(413, 'too long'), (401, 'API key')])
def test_model_refusals_are_explained(server, status, message):
    server.status = status
    with pytest.raises(llm.PrivateModelError, match=message):
        review()
