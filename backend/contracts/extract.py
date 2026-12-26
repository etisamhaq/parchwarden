"""Turn an uploaded contract into text, refusing anything we would read badly.

A clause we fail to read looks exactly like a missing clause, so a doubtful file
is rejected or carries a warning.
"""
from __future__ import annotations

import io
import re
import zipfile
from bisect import bisect_right
from dataclasses import dataclass, field

from django.conf import settings

from . import ocr

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
FALLBACK = '{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback'
MAX_UNZIPPED = 200 * 1024 * 1024
CLAUSE = re.compile(r'^\s*(?:(?:clause|section|article)\s+)?(\d{1,3}(?:\.\d{1,3}){0,4})[.):]?\s+\S', re.I | re.M)


class ExtractError(ValueError):
    """The file cannot be read reliably. The message is shown to the user."""


@dataclass
class Extracted:
    text: str
    page_starts: list[int] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _tidy(text: str) -> str:
    text = text.replace('\x00', '').replace('\r\n', '\n').replace('\r', '\n')
    return re.sub(r'\n{3,}', '\n\n', re.sub(r'[ \t\u00a0]+', ' ', text)).strip()


def _pdf(data: bytes) -> Extracted:
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(''):
            raise ExtractError('This PDF is password protected. Remove the password and upload it again.')
        if len(reader.pages) > settings.MAX_PDF_PAGES:
            raise ExtractError(f'This PDF has more than {settings.MAX_PDF_PAGES} pages.')
        pages = [_tidy(p.extract_text() or '') for p in reader.pages]
    except ExtractError:
        raise
    except Exception as exc:  # pypdf raises many types on damaged files
        raise ExtractError('This PDF could not be read. It may be damaged.') from exc
    # A scan can still carry a short stamp, such as an e-signature number.
    scanned = [n for n, (p, text) in enumerate(zip(reader.pages, pages)) if len(text) < 200 and _has_image(p)]
    read = _recognise(data, scanned) if scanned else {}
    for n, page in read.items():
        if len(page.text) > len(pages[n]):
            pages[n] = _tidy(page.text)
    empty = [n for n, text in enumerate(pages, 1) if len(text) < 20]
    if len(empty) * 2 > len(pages) or not pages:
        raise ExtractError('Too little text could be read from this PDF. Upload a clearer scan or the original file.')
    out = Extracted('')
    for text in pages:
        if out.text:
            out.text += '\n'
        out.page_starts.append(len(out.text))
        out.text += text
    if empty:
        out.warnings.append('No text could be read on page ' + ', '.join(map(str, empty)) +
                            '. Clauses there will look missing.')
    recognised = [n + 1 for n in sorted(read) if n + 1 not in empty]
    if recognised:
        out.warnings.append('Text recognition was used on page ' + ', '.join(map(str, recognised)) +
                            '. It can misread words and numbers, so check quotes against the original.')
    unclear = [n + 1 for n in sorted(read) if n + 1 not in empty and read[n].confidence < ocr.CLEAR]
    if unclear:
        out.warnings.append('The scan is hard to read on page ' + ', '.join(map(str, unclear)) +
                            '. Check these pages by hand.')
    return out


def _has_image(page) -> bool:
    """True if the page draws a picture, directly or inside a form."""
    def search(resources, depth):
        objects = resources.get_object().get('/XObject') if resources else None
        for item in (objects.get_object().values() if objects else ()):
            item = item.get_object()
            if item.get('/Subtype') == '/Image' or (depth and search(item.get('/Resources'), depth - 1)):
                return True
        return False
    try:
        return search(page.get('/Resources'), 3) or b' ID ' in (contents.get_data() if (contents := page.get_contents()) else b'')
    except Exception:  # malformed resources: let text recognition try
        return True


def _recognise(data: bytes, pages: list[int]) -> dict[int, ocr.Page]:
    if len(pages) > settings.MAX_SCANNED_PAGES:
        raise ExtractError(f'This PDF has {len(pages)} scanned pages, and at most {settings.MAX_SCANNED_PAGES} can '
                           'be read at once. Split it into smaller files and upload them in order.')
    try:
        return ocr.read(data, pages)
    except ocr.OcrError as exc:
        raise ExtractError(str(exc)) from exc


def _paragraph(p) -> str:
    """Text of one paragraph, including content controls, links and text boxes' own runs."""
    parts: list[str] = []

    def walk(node):
        for child in node:
            if child.tag in (FALLBACK, W + 'p', W + 'pPr'):
                continue  # nested paragraphs are visited on their own
            if child.tag == W + 't':
                parts.append(child.text or '')
            elif child.tag in (W + 'tab', W + 'br', W + 'cr'):
                parts.append(' ')
            elif child.tag == W + 'noBreakHyphen':
                parts.append('-')
            else:
                walk(child)
    walk(p)
    return ''.join(parts)


def _docx(data: bytes) -> Extracted:
    import docx
    from lxml import etree

    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if sum(i.file_size for i in z.infolist()) > MAX_UNZIPPED:
                raise ExtractError('This Word file is too large to open safely.')
        document = docx.Document(io.BytesIO(data))
        roots = [document.element.body]
        for part in document.part.package.iter_parts():
            if str(part.partname) in ('/word/footnotes.xml', '/word/endnotes.xml'):
                roots.append(etree.fromstring(part.blob, etree.XMLParser(resolve_entities=False, no_network=True)))
    except ExtractError:
        raise
    except Exception as exc:
        raise ExtractError('This Word file could not be read. It may be damaged.') from exc
    changes = {W + t for t in ('ins', 'del', 'moveFrom', 'moveTo')}
    if any(el.tag in changes for root in roots for el in root.iter()):
        raise ExtractError('This Word file has tracked changes. Accept or reject them, then upload it '
                           'again, so it is clear which text applies.')
    lines, numbered = [], False
    for root in roots:
        for p in root.iter(W + 'p'):
            if any(a.tag == FALLBACK for a in p.iterancestors()):
                continue
            numbered = numbered or p.find(f'{W}pPr/{W}numPr') is not None
            lines.append(_paragraph(p))
    out = Extracted(_tidy('\n'.join(lines)))
    if numbered:
        out.warnings.append('Word numbers some clauses automatically, and those numbers cannot be read. '
                            'Upload a PDF copy if you need clause numbers.')
    return out


def _txt(data: bytes) -> Extracted:
    try:
        return Extracted(_tidy(data.decode('utf-8-sig')))
    except UnicodeDecodeError as exc:
        raise ExtractError('This text file is not saved as UTF-8.') from exc


def extract(name: str, data: bytes) -> Extracted:
    if len(data) > settings.MAX_UPLOAD_BYTES:
        raise ExtractError(f'The file is larger than {settings.MAX_UPLOAD_BYTES // 1024 // 1024} MB.')
    suffix = name.rsplit('.', 1)[-1].lower() if '.' in name else ''
    if suffix == 'pdf':
        out = _pdf(data)
    elif suffix == 'docx':
        out = _docx(data)
    elif suffix == 'txt':
        out = _txt(data)
    else:
        raise ExtractError('Upload a PDF, Word (.docx) or text file.')
    if len(out.text) < 50:
        raise ExtractError('No readable contract text was found in this file.')
    return out


def where(text: str, page_starts: list[int], start: int) -> str:
    """Describe a position the way a lawyer would: page, then nearest clause number."""
    parts = []
    if page_starts:
        parts.append(f'page {bisect_right(page_starts, start)}')
    line_end = text.find('\n', start)
    clauses = CLAUSE.findall(text, 0, len(text) if line_end < 0 else line_end)
    if clauses:
        parts.append(f'clause {clauses[-1]}')
    return ', '.join(parts)
