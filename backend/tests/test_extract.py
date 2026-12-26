import io
import zipfile

import docx
import pytest
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from contracts.extract import ExtractError, extract, where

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


def test_scanned_and_locked_pdfs_are_refused():
    with pytest.raises(ExtractError, match='scan'):
        extract('c.pdf', make_pdf(['', '', BODY]))
    with pytest.raises(ExtractError, match='password'):
        extract('c.pdf', make_pdf([BODY], password='secret'))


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
