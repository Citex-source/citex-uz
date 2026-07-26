"""Pre-chunking text cleaning for similarity (plagiarism) check.

Goal: reduce false positives by stripping segments that are *expected* to overlap
with the corpus (bibliographies, quotes in quotes, boilerplate academic phrases,
running headers/footers). Removing them BEFORE chunking means we never embed or
score them, so the similarity % reflects genuine textual overlap.

Scope: heuristic, language-RU+EN, no ML. Conservative: when unsure, keep the text.
"""

import re

# ─── Bibliography section markers ───

# Russian + English + Uzbek section headers that start a references list.
# Allow trailing punctuation (":", ".", "—") so "REFERENCES:" / "Литература."
# / "References —" are caught.
_HEADER_NAMES = r"""(?:
        список\s+(?:использованн(?:ой|ых)\s+)?(?:литератур[ыа]|источник[ов]+)
      | библиографическ(?:ий|ие)\s+список
      | библиография
      | литература
      | references
      | bibliography
      | works\s+cited
      | cited\s+works
      | citations
      | reference\s+list
      | foydalanilgan\s+adabiyotlar
      | adabiyotlar(?:\s+ro['ʻ`]yxati)?
    )"""

# Strict: header is the only meaningful content on the line.
BIBLIOGRAPHY_HEADERS = re.compile(
    rf"""
    ^[ \t]*
    {_HEADER_NAMES}
    [ \t.:;,—\-]*$
    """,
    re.IGNORECASE | re.MULTILINE | re.VERBOSE,
)

# Loose: header at start of line, may have content after (typical when a PDF
# extractor flattens "REFERENCES\n\n1. Ivanov..." into "REFERENCES 1. Ivanov...").
BIBLIOGRAPHY_HEADERS_LOOSE = re.compile(
    rf"""
    (?:^|\n)
    [ \t]*
    {_HEADER_NAMES}
    [ \t.:;,—\-]*
    """,
    re.IGNORECASE | re.VERBOSE,
)

# Numbered list line: "1. ", "1) ", "[1] " at the start of a line.
NUMBERED_LIST_LINE = re.compile(
    r"^[ \t]*(?:\d{1,3}[.)\]]|\[\d{1,3}\])[ \t]+\S",
    re.MULTILINE,
)


# ─── Quoted citations (explicit quotations) ───

# Standard Cyrillic «», English "…" and "…"/'…'. Keep length 10..400 to avoid
# stripping single words or stripping huge nested quotes that may be tables.
QUOTED_CITATION = re.compile(
    r"""
    (?:
        «[^«»]{10,400}»
      | "[^"\n]{10,400}"
      | "[^"\n]{10,400}"
      | '[^'\n]{10,400}'
    )
    """,
    re.VERBOSE,
)


# ─── Running headers/footers (typical PyMuPDF artifact) ───
# Short lines repeated on most pages: page numbers, volume headers.
PAGE_NUMBER_LINE = re.compile(r"^\s*\d{1,4}\s*$", re.MULTILINE)
BARE_HEADER_LINE = re.compile(r"^\s*[-—–·]{1,3}\s*\d{1,4}\s*[-—–·]{1,3}\s*$", re.MULTILINE)

# Whitespace normalizers
MULTI_NEWLINE = re.compile(r"\n{3,}")
MULTI_SPACE = re.compile(r"[ \t]{2,}")


def _find_dense_numbered_block(text: str, search_from: int) -> int | None:
    """Return offset of the first numbered list line in a dense block.

    "Dense" = at least 6 numbered lines within 3000 chars of each other.
    That's enough to distinguish a real references list from an enumerated
    paragraph in the body ("There are three reasons: 1. ... 2. ... 3. ...").
    """
    matches = [m for m in NUMBERED_LIST_LINE.finditer(text) if m.start() >= search_from]
    if len(matches) < 6:
        return None
    for i in range(len(matches) - 5):
        if matches[i + 5].start() - matches[i].start() <= 3000:
            return matches[i].start()
    return None


def strip_bibliography(text: str) -> tuple[str, bool]:
    """Cut text at the first bibliography section we can identify.

    Search from 30% of the document onward — anything before that is body
    prose. Three detectors run in order:
      1. Strict header on its own line ("References" / "Литература" / etc).
      2. Loose header at start of line ("REFERENCES 1. Ivanov...") — common
         when PDF extractor flattens whitespace.
      3. Dense numbered-list block (≥6 entries within 3000 chars) — catches
         references lists where the heading was dropped during PDF extract.
    """
    if not text:
        return text, False

    cutoff = int(len(text) * 0.3)

    m = BIBLIOGRAPHY_HEADERS.search(text, cutoff)
    if m:
        return text[:m.start()].rstrip(), True

    m = BIBLIOGRAPHY_HEADERS_LOOSE.search(text, cutoff)
    if m:
        return text[:m.start()].rstrip(), True

    dense_at = _find_dense_numbered_block(text, len(text) // 2)
    if dense_at is not None:
        return text[:dense_at].rstrip(), True

    return text, False


def strip_quoted_citations(text: str) -> tuple[str, int]:
    """Remove quoted citations (cited material in quotes) from text.

    Quoted text — by convention — is attributed to its source, so it's not
    plagiarism even if it matches the corpus. We strip before embedding.

    Returns (cleaned_text, num_stripped).
    """
    if not text:
        return text, 0
    count = 0

    def _sub(_m):
        nonlocal count
        count += 1
        return " "

    return QUOTED_CITATION.sub(_sub, text), count


def strip_running_headers(text: str) -> str:
    """Remove likely page numbers and bare header lines."""
    if not text:
        return text
    text = PAGE_NUMBER_LINE.sub("", text)
    text = BARE_HEADER_LINE.sub("", text)
    return text


def normalize_whitespace(text: str) -> str:
    text = MULTI_NEWLINE.sub("\n\n", text)
    text = MULTI_SPACE.sub(" ", text)
    return text.strip()


def clean_for_similarity(text: str) -> dict:
    """Full cleaning pipeline: headers → bibliography → quotes → whitespace.

    Returns dict with:
      - `text`: cleaned text ready for chunking
      - `original_word_count`, `cleaned_word_count`
      - `bibliography_stripped`: bool
      - `quotes_stripped`: int
      - `reduction_pct`: how much was removed
    """
    original = text or ""
    original_wc = len(original.split())

    t = strip_running_headers(original)
    t, bib_stripped = strip_bibliography(t)
    t, quotes_stripped = strip_quoted_citations(t)
    t = normalize_whitespace(t)

    cleaned_wc = len(t.split())
    reduction = (
        round((1 - cleaned_wc / original_wc) * 100, 1)
        if original_wc > 0 else 0.0
    )

    return {
        "text": t,
        "original_word_count": original_wc,
        "cleaned_word_count": cleaned_wc,
        "bibliography_stripped": bib_stripped,
        "quotes_stripped": quotes_stripped,
        "reduction_pct": reduction,
    }
