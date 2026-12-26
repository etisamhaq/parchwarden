"""Read scanned pages with Tesseract, on this server only."""
from __future__ import annotations

import io
import os
import shutil
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

from django.conf import settings
from PIL import Image

CLEAR = 75      # average word confidence, 0 to 100, below which a page gets a warning
MAX_SIDE = 5000  # pixels; stops an oversized page from using all the memory
_one_file = threading.Lock()  # PDFium is not thread-safe, and OCR uses the whole processor


class OcrError(ValueError):
    """The scan cannot be read. The message is shown to the user."""


@dataclass
class Page:
    text: str
    confidence: float


def _render(pdf, number: int) -> bytes:
    page = pdf[number]
    scale = min(300 / 72, MAX_SIDE / max(page.get_size()))
    out = io.BytesIO()
    page.render(scale=scale, grayscale=True).to_pil().save(out, 'PNG', compress_level=1, dpi=(300, 300))
    return out.getvalue()


def _tesseract(image: bytes, deadline: float) -> Page:
    left = deadline - time.monotonic()
    if left <= 0:
        raise subprocess.TimeoutExpired('tesseract', 0)
    done = subprocess.run(
        ['tesseract', 'stdin', 'stdout', '-l', settings.OCR_LANGUAGES, '--psm', '1', 'tsv'],
        input=image, capture_output=True, timeout=left, check=True,
        env={**os.environ, 'OMP_THREAD_LIMIT': '1'})
    return _words(done.stdout.decode('utf-8', 'replace'))


def _read_page(image: bytes, deadline: float) -> Page:
    page = _tesseract(image, deadline)
    if page.confidence >= CLEAR:
        return page
    # Pages with little text can be upside down without Tesseract noticing.
    turned = io.BytesIO()
    Image.open(io.BytesIO(image)).rotate(180).save(turned, 'PNG', compress_level=1, dpi=(300, 300))
    return max(page, _tesseract(turned.getvalue(), deadline), key=lambda p: p.confidence)


def _words(tsv: str) -> Page:
    """Rebuild lines from Tesseract's table of words."""
    text, scores, line, paragraph = '', [], None, None
    for row in tsv.splitlines()[1:]:
        cells = row.split('\t')
        if len(cells) != 12 or cells[0] != '5' or not cells[11].strip():
            continue
        if text:
            text += ' ' if cells[2:5] == line else '\n' if cells[2:4] == paragraph else '\n\n'
        line, paragraph = cells[2:5], cells[2:4]
        text += cells[11].strip()
        scores.append(float(cells[10]))
    return Page(text, sum(scores) / len(scores) if scores else 0.0)


def read(data: bytes, pages: list[int]) -> dict[int, Page]:
    """Text of the given zero-based pages."""
    if not shutil.which('tesseract'):
        raise OcrError('This PDF has scanned pages, and text recognition is not installed on this server.')
    import pypdfium2

    deadline = time.monotonic() + settings.OCR_TIMEOUT
    if not _one_file.acquire(timeout=settings.OCR_TIMEOUT / 2):
        raise OcrError('Another scan is being read. Try again in a few minutes.')
    found: dict[int, Page] = {}
    size = max(1, settings.OCR_PROCESSES)
    try:
        pdf = pypdfium2.PdfDocument(data)
        try:
            with ThreadPoolExecutor(size) as pool:
                for i in range(0, len(pages), size):  # in groups, to limit memory
                    group = pages[i:i + size]
                    images = [_render(pdf, n) for n in group]
                    found.update(zip(group, pool.map(lambda image: _read_page(image, deadline), images)))
        finally:
            pdf.close()
    except subprocess.TimeoutExpired as exc:
        raise OcrError('Reading this scan took too long. Split it into smaller files.') from exc
    except (subprocess.CalledProcessError, OSError, pypdfium2.PdfiumError) as exc:
        raise OcrError('Text recognition failed on this PDF. It may be damaged, or OCR_LANGUAGES may name a '
                       'language that is not installed.') from exc
    finally:
        _one_file.release()
    return found
