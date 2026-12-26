"""Compare the firm's DORA register with what the signed contract says.

These checks are plain text matching with no model involved. "Not found" means a
person should look; it is not proof that the register is wrong.
"""
from __future__ import annotations

import csv
import io
import re
from decimal import Decimal, InvalidOperation

from reviews.quotes import normalise

COLUMNS = ['contract_reference', 'provider_name', 'provider_lei', 'subcontractors',
           'data_locations', 'annual_value', 'currency']
REQUIRED = {'contract_reference', 'provider_name'}
MAX_ROWS = 5000


class RegisterError(ValueError):
    pass


def parse(data: bytes) -> list[dict]:
    if len(data) > 5 * 1024 * 1024:
        raise RegisterError('The register file is larger than 5 MB.')
    try:
        text = data.decode('utf-8-sig')
    except UnicodeDecodeError as exc:
        raise RegisterError('Save the register as a UTF-8 CSV file.') from exc
    header = text.split('\n', 1)[0]
    delimiter = ';' if header.count(';') > header.count(',') else ','
    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    missing = REQUIRED - {(c or '').strip() for c in reader.fieldnames or []}
    if missing:
        raise RegisterError('Missing column: ' + ', '.join(sorted(missing)) + '.')
    rows, seen = [], set()
    for line, raw in enumerate(reader, 2):
        row = {(k or '').strip(): v.strip() for k, v in raw.items() if isinstance(v, str)}
        row = {c: row.get(c, '') for c in COLUMNS}
        if not any(row.values()):
            continue
        if not row['contract_reference'] or not row['provider_name']:
            raise RegisterError(f'Row {line} needs a contract reference and a provider name.')
        if len(row['contract_reference']) > 100:
            raise RegisterError(f'Row {line} has a contract reference longer than 100 characters.')
        if row['contract_reference'] in seen:
            raise RegisterError(f'Row {line} repeats reference {row["contract_reference"]}.')
        seen.add(row['contract_reference'])
        if row['annual_value'] and not re.fullmatch(r'\d+(\.\d{1,2})?', row['annual_value']):
            raise RegisterError(f'Row {line}: write the annual value as a plain number, such as 120000.00.')
        rows.append(row)
        if len(rows) > MAX_ROWS:
            raise RegisterError(f'The register has more than {MAX_ROWS} rows.')
    if not rows:
        raise RegisterError('The register has no rows.')
    return rows


def _has(needle: str, haystack: str) -> bool:
    needle = normalise(needle)[0].strip()
    return bool(needle) and re.search(rf'(?<!\w){re.escape(needle)}(?!\w)', haystack) is not None


def _amounts(text: str) -> set[Decimal]:
    """Every number in the text, read in both English and continental notation."""
    found = set()
    for token in re.findall(r"\d[\d.,' ]*", text):
        token = re.sub(r"[' ]", '', token).rstrip('.,')
        for thousands, point in ((',', '.'), ('.', ',')):
            head, _, tail = token.partition(point)
            groups = head.split(thousands)
            if tail and not tail.isdigit():
                continue
            if len(groups) > 1 and not (1 <= len(groups[0]) <= 3 and all(len(g) == 3 for g in groups[1:])):
                continue
            try:
                found.add(Decimal(''.join(groups) + (f'.{tail}' if tail else '')))
            except InvalidOperation:
                continue
    return found


def compare(entry: dict, texts: list[str]) -> list[dict]:
    raw = '\n'.join(texts)
    folded = normalise(raw)[0]
    checks = [('Provider', entry['provider_name'], _has(entry['provider_name'], folded))]
    if entry['provider_lei']:
        checks.append(('Provider LEI', entry['provider_lei'], _has(entry['provider_lei'], folded)))
    for label, column in (('Subcontractor', 'subcontractors'), ('Data location', 'data_locations')):
        for value in filter(None, (v.strip() for v in re.split(r'[|;]', entry[column]))):
            checks.append((label, value, _has(value, folded)))
    if entry['annual_value']:
        shown = f'{entry["annual_value"]} {entry["currency"]}'.strip()
        checks.append(('Annual value', shown, Decimal(entry['annual_value']) in _amounts(raw)))
    return [{'field': f, 'value': v, 'found': ok} for f, v, ok in checks]
