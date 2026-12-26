"""Check that a quote the model gives really appears in the contract."""
from __future__ import annotations

import unicodedata
from typing import Optional

#: Shorter "quotes" match almost anything, so they prove nothing.
MIN_QUOTE_CHARS = 20

_SAME = {'“': '"', '”': '"', '„': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '\u00ad': ''}


def normalise(text: str) -> tuple[str, list[int]]:
    """Fold case, spacing and typography; keep each character's original index."""
    out: list[str] = []
    index: list[int] = []
    for i, raw in enumerate(text):
        for ch in unicodedata.normalize('NFKC', _SAME.get(raw, raw)).casefold():
            if ch.isspace():
                if not out or out[-1] == ' ':
                    continue
                ch = ' '
            out.append(ch)
            index.append(i)
    return ''.join(out), index


def locate(quote: str, document: str) -> Optional[tuple[int, int]]:
    """Return (start, end) of ``quote`` in ``document``, or None if not found."""
    needle = normalise(quote)[0].strip(' "\'')
    if len(needle) < MIN_QUOTE_CHARS:
        return None
    haystack, index = normalise(document)
    at = haystack.find(needle)
    if at < 0:
        return None
    return index[at], index[at + len(needle) - 1] + 1
