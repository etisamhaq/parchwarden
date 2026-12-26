import io
import shutil
import zipfile

import docx
import pytest
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from contracts import ocr
from contracts.extract import ExtractError, extract, where
from reviews.quotes import locate

BODY = '4.1 The Provider shall keep all data in Amsterdam and shall not move it.'


def make_pdf(pages, password=None):
    w = PdfWriter()
    font = w._add_object(DictionaryObject({
        NameObject('/Type'): NameObject('/Font'), NameObject('/Subtype'): NameObject('/Type1'),
        NameObject('/BaseFont'): NameObject('/Helvetica')}))
    for text in pages:
        page = w.add_blank_page(600, 800)
        stream = DecodedStreamObject()
        lines = ''.join(f'({line}) Tj T* ' for line in text.split('\n'))
        stream.set_data(f'BT /F1 12 Tf 14 TL 50 700 Td {lines}ET'.encode())
        page[NameObject('/Contents')] = w._add_object(stream)
        page[NameObject('/Resources')] = DictionaryObject(
            {NameObject('/Font'): DictionaryObject({NameObject('/F1'): font})})
    if password:
        w.encrypt(password)
    out = io.BytesIO()
    w.write(out)
    return out.getvalue()


def save(document):
    out = io.BytesIO()
    document.save(out)
    return out.getvalue()


def test_pdf_text_and_location():
    out = extract('c.pdf', make_pdf(['1. Services\nThe Provider hosts the platform.', BODY]))
    at = out.text.index('The Provider shall keep')
    assert where(out.text, out.page_starts, at) == 'page 2, clause 4.1'
    assert not out.warnings


def test_pdf_with_an_unreadable_page_warns():
    out = extract('c.pdf', make_pdf([BODY, '', BODY]))
    assert 'page 2' in out.warnings[0]


def test_empty_and_locked_pdfs_are_refused():
    with pytest.raises(ExtractError, match='Too little text'):
        extract('c.pdf', make_pdf(['', '', BODY]))
    with pytest.raises(ExtractError, match='password'):
        extract('c.pdf', make_pdf([BODY], password='secret'))


SCAN = """6. Audit
6.1 The Customer may audit the Provider once in any
twelve-month period, on sixty days written notice.
6.2 The annual fee is EUR 120,000.00."""


def make_scan(pages, angle=0, blur=0, stamp=''):
    """A PDF whose pages are pictures of text, with an optional line of real text on top."""
    images = []
    for text in pages:
        image = Image.new('L', (1654, 2339), 255)
        ImageDraw.Draw(image).multiline_text((150, 500), text, font=ImageFont.load_default(36), fill=0, spacing=16)
        images.append(image.filter(ImageFilter.GaussianBlur(blur)).rotate(angle, expand=True, fillcolor=255))
    out = io.BytesIO()
    images[0].save(out, 'PDF', resolution=200, save_all=True, append_images=images[1:])
    if not stamp:
        return out.getvalue()
    w = PdfWriter(clone_from=io.BytesIO(out.getvalue()))
    top = PdfReader(io.BytesIO(make_pdf([stamp]))).pages[0]
    for page in w.pages:
        page.merge_page(top)
    out = io.BytesIO()
    w.write(out)
    return out.getvalue()


needs_tesseract = pytest.mark.skipif(not shutil.which('tesseract'), reason='Tesseract is not installed')


@needs_tesseract
@pytest.mark.parametrize('options', [{}, {'angle': 180}, {'stamp': 'Envelope ID 1234-5678-90AB-CDEF-0001'}])
def test_scans_are_read_with_page_and_clause(options):
    out = extract('c.pdf', make_scan(['1. Services\nThe Provider hosts the payment platform.\n' * 4, SCAN], **options))
    start, end = locate('The Customer may audit the Provider once in any twelve-month period', out.text)
    assert where(out.text, out.page_starts, start) == 'page 2, clause 6.1'
    assert 'EUR 120,000.00' in out.text
    assert len(out.warnings) == 1 and 'recognition was used on page 1, 2' in out.warnings[0]


@needs_tesseract
def test_only_scanned_pages_of_a_mixed_pdf_are_recognised():
    w = PdfWriter(clone_from=io.BytesIO(make_pdf([BODY])))
    w.append(io.BytesIO(make_scan([SCAN])))
    data = io.BytesIO()
    w.write(data)
    out = extract('c.pdf', data.getvalue())
    assert BODY in out.text and 'twelve-month' in out.text
    assert 'page 2.' in out.warnings[0]


@needs_tesseract
def test_unreadable_scan_is_refused_or_flagged():
    try:
        out = extract('c.pdf', make_scan([SCAN], blur=7))
    except ExtractError as exc:
        assert 'Too little text' in str(exc) or 'No readable' in str(exc)
    else:
        assert any('hard to read' in w for w in out.warnings)


def test_low_confidence_pages_are_flagged(monkeypatch):
    monkeypatch.setattr(ocr, 'read', lambda data, pages: {n: ocr.Page(BODY, 90 - 40 * n) for n in pages})
    out = extract('c.pdf', make_scan([SCAN, SCAN]))
    assert 'hard to read on page 2.' in out.warnings[1]


def test_scan_limits(settings, monkeypatch):
    settings.MAX_SCANNED_PAGES = 1
    with pytest.raises(ExtractError, match='2 scanned pages'):
        extract('c.pdf', make_scan([SCAN, SCAN]))
    monkeypatch.setattr(ocr.shutil, 'which', lambda name: None)
    with pytest.raises(ExtractError, match='not installed'):
        extract('c.pdf', make_scan([SCAN]))


def test_recognition_time_limit(settings, monkeypatch):
    settings.OCR_TIMEOUT = 0
    monkeypatch.setattr(ocr.shutil, 'which', lambda name: name)
    with pytest.raises(ExtractError, match='too long'):
        extract('c.pdf', make_scan([SCAN]))


@pytest.mark.parametrize('name', ['c.pdf', 'c.docx'])
def test_damaged_files_are_refused(name):
    with pytest.raises(ExtractError, match='could not be read'):
        extract(name, b'not really a document at all')


def test_docx_reads_tables_and_content_controls():
    d = docx.Document()
    d.add_paragraph(BODY)
    d.add_table(1, 1).rows[0].cells[0].text = 'Availability is 99.9 percent'
    sdt, content = OxmlElement('w:sdt'), OxmlElement('w:sdtContent')
    p = d.add_paragraph('Text inside a content control')._p
    p.addprevious(sdt)
    sdt.append(content)
    content.append(p)
    text = extract('c.docx', save(d)).text
    assert 'Availability is 99.9 percent' in text and 'inside a content control' in text


def test_docx_with_tracked_changes_is_refused():
    d = docx.Document()
    p = d.add_paragraph(BODY)
    ins = OxmlElement('w:ins')
    ins.set(qn('w:id'), '1')
    ins.append(p.runs[0]._r)
    p._p.append(ins)
    with pytest.raises(ExtractError, match='tracked changes'):
        extract('c.docx', save(d))


def test_docx_reads_footnotes_and_warns_about_numbering():
    d = docx.Document()
    d.add_paragraph(BODY)
    n = OxmlElement('w:numPr')
    d.add_paragraph('An automatically numbered clause')._p.get_or_add_pPr().append(n)
    ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    src, out = zipfile.ZipFile(io.BytesIO(save(d))), io.BytesIO()
    with zipfile.ZipFile(out, 'w') as z:
        for item in src.namelist():
            data = src.read(item)
            if item == '[Content_Types].xml':
                data = data.replace(b'</Types>', b'<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/></Types>')
            if item == 'word/_rels/document.xml.rels':
                data = data.replace(b'</Relationships>', b'<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/></Relationships>')
            z.writestr(item, data)
        z.writestr('word/footnotes.xml', f'<w:footnotes xmlns:w="{ns}"><w:footnote><w:p><w:r><w:t>Except in Ireland.</w:t></w:r></w:p></w:footnote></w:footnotes>')
    got = extract('c.docx', out.getvalue())
    assert 'Except in Ireland.' in got.text and 'automatically' in got.warnings[0]


def test_other_types_and_empty_text_are_refused():
    for name, data in (('c.exe', b'x' * 100), ('c', b'x' * 100), ('c.txt', b'  '), ('c.txt', b'\xff\xfe' * 60)):
        with pytest.raises(ExtractError):
            extract(name, data)
