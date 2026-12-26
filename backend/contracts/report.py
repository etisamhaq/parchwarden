"""Word report for one review."""
from __future__ import annotations

import io

from docx import Document as Docx
from docx.shared import Pt, RGBColor

from reviews.engine import NOT_ASSESSED, rulepack, summarise

LABEL = {'met': 'Covered', 'partial': 'Partly covered', 'missing': 'Missing',
         'conflicting': 'Conflicts with DORA', NOT_ASSESSED: 'Check by hand'}
ORDER = ['conflicting', 'missing', 'partial', NOT_ASSESSED, 'met']
SEVERITY = ['critical', 'high', 'medium', 'low']


def _clean(value) -> str:
    """Drop characters that are not allowed in a Word file."""
    return ''.join(c for c in str(value) if c in '\n\t' or ord(c) >= 32 and not 0xD800 <= ord(c) <= 0xDFFF
                   and ord(c) not in (0xFFFE, 0xFFFF))


def _line(doc, label: str, text) -> None:
    p = doc.add_paragraph()
    p.add_run(f'{label}: ').bold = True
    p.add_run(_clean(text))


def render(review, outdated: bool) -> bytes:
    contract, findings = review.contract, list(review.findings.select_related('decided_by'))
    decided = sum(f.decision is not None for f in findings)
    approved = review.rulepack['legal_review']['status'] == 'approved'
    clauses = {r['id']: r.get('clause', '') for r in rulepack()['rules']} \
        if rulepack()['version'] == review.rulepack['version'] else {}
    finals = sorted(((f, f.final) for f in findings),
                    key=lambda x: (ORDER.index(x[1]['status']), SEVERITY.index(x[1]['severity'])))
    counts = summarise([final for _, final in finals])['counts']

    doc = Docx()
    doc.styles['Normal'].font.name, doc.styles['Normal'].font.size = 'Calibri', Pt(10.5)
    doc.add_heading('DORA contract review', 0)
    warnings = []
    if not approved:
        warnings.append('Draft: a lawyer has not approved the rules and suggested wording used here.')
    if decided < len(findings):
        warnings.append(f'Draft: a person has confirmed {decided} of {len(findings)} findings.')
    if outdated:
        warnings.append('Outdated: the contract or its settings changed after this review.')
    for name, warning in _document_warnings(contract):
        warnings.append(f'{name}: {warning}')
    for w in warnings:
        doc.add_paragraph().add_run(_clean(w)).font.color.rgb = RGBColor(0x9A, 0x3B, 0x2E)

    _line(doc, 'Vendor', contract.vendor)
    _line(doc, 'Contract', contract.title + (f' ({contract.reference})' if contract.reference else ''))
    _line(doc, 'Critical or important function', 'Yes' if review.inputs['critical'] else 'No')
    _line(doc, 'Subcontracting permitted', 'Yes' if review.inputs['subcontracting'] else 'No')
    table = doc.add_table(rows=1, cols=2, style='Light Grid Accent 1')
    table.rows[0].cells[0].text, table.rows[0].cells[1].text = 'Result', 'Rules'
    for s in ORDER:
        cells = table.add_row().cells
        cells[0].text, cells[1].text = LABEL[s], str(counts[s])

    doc.add_heading('Findings', 1)
    for f, final in finals:
        doc.add_heading(_clean(f'{LABEL[final["status"]]}: {final["title"]}'), 2)
        _line(doc, 'Reference', f'{final["reference"]} ({final["severity"]})')
        _line(doc, 'Rule', final['requirement'])
        if final['quote']:
            place = ', '.join(x for x in (final['document_name'], final['location']) if x)
            _line(doc, f'Contract text ({place})', '“' + ' '.join(final['quote'].split()) + '”')
        for key, label in (('gap', 'Gap'), ('fix', 'Suggested change')):
            if final.get(key) and final['status'] != 'met':
                _line(doc, label, final[key])
        if final['status'] in ('missing', 'partial', 'conflicting') and clauses.get(f.rule_id):
            _line(doc, 'Suggested wording' if approved else 'Draft wording, not approved', clauses[f.rule_id])
        if f.decision is None:
            _line(doc, 'Confirmed by', 'Nobody yet')
            if final['note']:
                _line(doc, 'Note', final['note'])
        else:
            who = f.decided_by.email if f.decided_by else 'a former user'
            _line(doc, 'Confirmed by', f'{who}, {f.decided_at:%d %B %Y}')
            if final.get('comment'):
                _line(doc, 'Comment', final['comment'])

    doc.add_heading('How this review was made', 1)
    _line(doc, 'Rules', f'{review.rulepack["name"]}, version {review.rulepack["version"]}')
    _line(doc, 'Model', f'{review.model}, on the private endpoint set by the operator')
    _line(doc, 'Finished', f'{review.finished_at:%d %B %Y %H:%M} UTC')
    for d in review.inputs['documents']:
        _line(doc, d['name'], f'SHA-256 {d["sha256"]}')
    doc.add_paragraph('This report supports a professional review. It is not legal advice.')
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


def _document_warnings(contract):
    return [(d.name, w) for d in contract.documents.all() for w in d.warnings]
