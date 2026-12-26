import signal
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from contracts import jobs


class Command(BaseCommand):
    help = 'Run contract reviews and delete expired contracts.'

    def add_arguments(self, parser):
        parser.add_argument('--once', action='store_true', help='Finish waiting jobs, then exit.')

    def handle(self, *args, once=False, **options):
        self.stopping = False
        signal.signal(signal.SIGTERM, lambda *_: setattr(self, 'stopping', True))
        next_purge = 0.0
        while not self.stopping:
            if not once:
                close_old_connections()
            if time.monotonic() >= next_purge:
                jobs.purge_expired()
                next_purge = time.monotonic() + 3600
            review = jobs.claim_next()
            if review:
                jobs.run(review)
            elif once:
                return
            else:
                time.sleep(2)
