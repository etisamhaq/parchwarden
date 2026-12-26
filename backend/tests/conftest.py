import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from reviews import engine


class ModelServer:
    """A real local HTTP server, so the genuine client code is exercised."""

    def __init__(self):
        self.requests, self.replies, self.status, self.headers = [], [], 200, {}
        self.usage = None
        self.statuses = []  # used up first, then self.status
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                outer.requests.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
                content = outer.replies.pop(0) if outer.replies and not outer.statuses else '[]'
                body = json.dumps({'choices': [{'message': {'content': content}, 'finish_reason': 'stop'}],
                                   'usage': outer.usage})
                self.send_response(outer.statuses.pop(0) if outer.statuses else outer.status)
                for k, v in outer.headers.items():
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(body.encode())

            def log_message(self, *args):
                pass

        self.httpd = HTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.httpd.server_port}/v1'
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


@pytest.fixture
def server(settings):
    s = ModelServer()
    settings.PRIVATE_LLM_BASE_URL = s.url
    yield s
    s.close()


@pytest.fixture
def decoy():
    s = ModelServer()
    yield s
    s.close()


def answers(critical=False, subcontracting=False, **override):
    base = {'status': 'missing', 'quote': '', 'gap': 'Absent', 'fix': 'Add it'}
    rules = engine.rules_for(critical, subcontracting)
    items = [{'rule_id': r['id'], **base, **override.get(r['id'].replace('-', '_'), {})} for r in rules]
    n = engine.BATCH_SIZE
    return [json.dumps(items[i:i + n]) for i in range(0, len(items), n)]
