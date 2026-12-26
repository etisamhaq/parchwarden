import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from reviews.engine import NOT_ASSESSED, Document, review_documents, rules_for

GAPS = {'partial', 'missing', 'conflicting'}


def score(expected: dict[str, str], actual: dict[str, str]) -> dict[str, int]:
    pairs = [(want, actual[rule]) for rule, want in expected.items()]
    return {
        'rules': len(pairs),
        'gaps': sum(w in GAPS for w, _ in pairs),
        'gaps_found': sum(w in GAPS and a in GAPS for w, a in pairs),
        'gaps_called_covered': sum(w in GAPS and a == 'met' for w, a in pairs),
        'false_alarms': sum(w == 'met' and a in GAPS for w, a in pairs),
        'check_by_hand': sum(a == NOT_ASSESSED for _, a in pairs),
        'exact': sum(w == a for w, a in pairs),
    }


class Command(BaseCommand):
    help = 'Measure review accuracy against contracts labelled by a person.'

    def add_arguments(self, parser):
        parser.add_argument('cases', nargs='?', default=str(settings.BASE_DIR / 'eval' / 'cases'))
        parser.add_argument('--min-recall', type=float, help='Exit with an error below this share of gaps found.')

    def handle(self, cases, min_recall, **options):
        files = sorted(Path(cases).glob('*.json'))
        if not files:
            raise CommandError(f'No .json cases in {cases}.')
        totals: dict[str, int] = {}
        for path in files:
            case = json.loads(path.read_text(encoding='utf-8'))
            critical, sub = case['critical'], case['subcontracting']
            wanted = {r['id'] for r in rules_for(critical, sub)}
            if set(case['expected']) != wanted:
                raise CommandError(f'{path.name}: label exactly these rules: {sorted(wanted)}')
            if bad := set(case['expected'].values()) - GAPS - {'met'}:
                raise CommandError(f'{path.name}: unknown labels {sorted(bad)}')
            result = review_documents([Document(**d) for d in case['documents']],
                                      critical=critical, subcontracting=sub)
            actual = {f['rule_id']: f['status'] for f in result['findings']}
            self.stdout.write(f'\n{case["name"]}')
            for rule, want in case['expected'].items():
                if actual[rule] != want:
                    self.stdout.write(f'  {rule}: expected {want}, got {actual[rule]}')
            for k, v in score(case['expected'], actual).items():
                totals[k] = totals.get(k, 0) + v
        recall = totals['gaps_found'] / totals['gaps'] if totals['gaps'] else 1.0
        self.stdout.write(f'\nModel {settings.PRIVATE_LLM_MODEL}, {len(files)} contracts, {totals["rules"]} rules')
        self.stdout.write(f'  Gaps found: {totals["gaps_found"]} of {totals["gaps"]} ({recall:.0%})')
        self.stdout.write(f'  Gaps wrongly called covered: {totals["gaps_called_covered"]}')
        self.stdout.write(f'  False alarms: {totals["false_alarms"]}')
        self.stdout.write(f'  Left to check by hand: {totals["check_by_hand"]}')
        self.stdout.write(f'  Exact label: {totals["exact"]} of {totals["rules"]}')
        if min_recall is not None and recall < min_recall:
            raise CommandError(f'Gaps found is below the required {min_recall:.0%}.')
