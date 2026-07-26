"""Hierarchical chunking for similarity check.

Pipeline: heading → paragraph → sliding word-window (120-180) with overlap.
Each chunk carries (char_start, char_end) offsets so we can map matched_spans
back to the cleaned text for side-by-side highlighting and token-level scoring.

Why not reuse chunker.py: that one serves article indexing (one big 400-word
window for broad semantic recall). Similarity check needs finer granularity
(precision over recall) — short chunks locate overlap at paragraph level, not
"this whole section looks familiar."
"""

import re
from dataclasses import dataclass, field, asdict
from typing import Iterable

# Sliding window defaults — sweet spot for e5-small on academic prose.
CHUNK_WORDS_MIN = 120
CHUNK_WORDS_TARGET = 160
CHUNK_WORDS_MAX = 200
OVERLAP_WORDS = 30

# Paragraphs shorter than this are merged with the next (reduces noise from
# lists like "1. Методы 2. Результаты 3. Выводы").
MIN_PARAGRAPH_WORDS = 20


@dataclass
class Chunk:
    index: int
    text: str
    char_start: int       # offset in the ORIGINAL cleaned text
    char_end: int         # exclusive
    word_count: int
    section_heading: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


# Headings we recognise as structural boundaries. These commonly appear as
# single-line uppercase/bold text or numbered section openers.
_HEADING_RE = re.compile(
    r"""
    ^\s*
    (?:
        (?:\d+(?:\.\d+)*[.)]\s+[^\n]{3,80})          # 1. / 1.2 / 1.2.3) headings
      | (?:[IVXLCM]{1,5}[.)]\s+[^\n]{3,80})          # Roman numeral
      | (?:[А-ЯA-ZЁ][А-ЯA-ZЁ\s\d\-]{3,80})\s*$       # ALL CAPS line
      | (?:(?:Введение|Заключение|Методы?|Результаты|Обсуждение|Литература|
             Abstract|Introduction|Methods?|Results?|Discussion|Conclusion|
             References|Kirish|Xulosa|Adabiyotlar)[:\s]*[^\n]{0,100})
    )
    \s*$
    """,
    re.IGNORECASE | re.MULTILINE | re.VERBOSE,
)


def _split_paragraphs_with_offsets(text: str) -> list[tuple[str, int, int]]:
    """Split on blank lines, keeping (paragraph_text, start_offset, end_offset)."""
    paragraphs = []
    pos = 0
    for m in re.finditer(r"[^\n]+(?:\n[^\n]+)*", text):
        start, end = m.start(), m.end()
        block = text[start:end].strip()
        if block:
            paragraphs.append((block, start, end))
    return paragraphs


def _merge_short_paragraphs(paragraphs: list[tuple[str, int, int]]) -> list[tuple[str, int, int]]:
    """Merge paragraphs shorter than MIN_PARAGRAPH_WORDS with the previous one."""
    if not paragraphs:
        return paragraphs
    merged: list[tuple[str, int, int]] = []
    for text, s, e in paragraphs:
        wc = len(text.split())
        if merged and wc < MIN_PARAGRAPH_WORDS:
            pt, ps, _ = merged[-1]
            merged[-1] = (pt + "\n" + text, ps, e)
        else:
            merged.append((text, s, e))
    return merged


def _window_paragraph(text: str, origin_offset: int) -> Iterable[tuple[str, int, int]]:
    """Sliding window over a paragraph: yield (chunk_text, char_start, char_end).

    If the paragraph fits in a single target window, emit it as one chunk.
    Else slide with OVERLAP_WORDS.
    """
    words_with_pos = [(m.group(), m.start(), m.end()) for m in re.finditer(r"\S+", text)]
    total = len(words_with_pos)
    if total == 0:
        return

    if total <= CHUNK_WORDS_MAX:
        yield text, origin_offset, origin_offset + len(text)
        return

    start = 0
    while start < total:
        end = min(start + CHUNK_WORDS_TARGET, total)
        _, char_s, _ = words_with_pos[start]
        _, _, char_e = words_with_pos[end - 1]
        chunk = text[char_s:char_e]
        yield chunk, origin_offset + char_s, origin_offset + char_e
        if end >= total:
            break
        start = end - OVERLAP_WORDS
        if start <= 0:  # guard: never regress to 0
            start = end


def hierarchical_chunks(text: str) -> list[Chunk]:
    """Produce list of Chunk with offsets into the input text.

    Strategy:
      1. Detect heading lines; each heading starts a new section.
      2. Within a section, split paragraphs on blank lines; merge short ones.
      3. For each paragraph, slide a word-window of 120-200 words with 30-word
         overlap.
      4. Record character offsets so we can highlight matched spans later.
    """
    if not text or not text.strip():
        return []

    # Find heading positions (start offsets).
    heading_positions: list[tuple[int, str]] = []  # (offset, heading_text)
    for m in _HEADING_RE.finditer(text):
        heading_positions.append((m.start(), m.group().strip()))
    heading_positions.append((len(text), ""))  # sentinel

    chunks: list[Chunk] = []
    chunk_idx = 0

    for i in range(len(heading_positions) - 1):
        sec_start, heading = heading_positions[i]
        sec_end, _ = heading_positions[i + 1]
        section_text = text[sec_start:sec_end]

        paragraphs = _split_paragraphs_with_offsets(section_text)
        paragraphs = _merge_short_paragraphs(paragraphs)

        for para_text, p_start, p_end in paragraphs:
            # Skip the heading line itself if it's the only content
            if heading and para_text.strip() == heading.strip():
                continue
            for ctext, cs, ce in _window_paragraph(para_text, sec_start + p_start):
                wc = len(ctext.split())
                if wc < 30:  # too short to produce meaningful embeddings
                    continue
                chunks.append(Chunk(
                    index=chunk_idx,
                    text=ctext,
                    char_start=cs,
                    char_end=ce,
                    word_count=wc,
                    section_heading=heading,
                ))
                chunk_idx += 1

    # Fallback: if heading split produced nothing, flat window over the doc.
    if not chunks:
        for ctext, cs, ce in _window_paragraph(text.strip(), 0):
            wc = len(ctext.split())
            if wc < 30:
                continue
            chunks.append(Chunk(
                index=len(chunks),
                text=ctext,
                char_start=cs,
                char_end=ce,
                word_count=wc,
            ))

    return chunks


# ─── Token-level overlap helpers ───

_TOKEN_RE = re.compile(r"[\p{L}\p{N}]+", re.UNICODE) if False else re.compile(r"[^\W_]+", re.UNICODE)


def tokenize_words(s: str) -> list[str]:
    """Lowercase word tokens (alphanumeric)."""
    if not s:
        return []
    return [t.lower() for t in _TOKEN_RE.findall(s) if len(t) >= 2]


def token_set(s: str, min_len: int = 4) -> set[str]:
    """Unique alpha-tokens for overlap scoring. Short tokens (пункт/и/ля) dropped."""
    return {t for t in tokenize_words(s) if len(t) >= min_len}


def make_shingles(tokens: list[str], k: int = 7) -> set[tuple[str, ...]]:
    """k-shingles: sequences of k consecutive tokens (preserves order).

    Used for phrase-level plagiarism detection — bag-of-words token_set
    cannot distinguish "scattered shared keywords" from "copy-paste of
    a real sentence". Shingle overlap captures the latter.
    """
    if len(tokens) < k:
        return set()
    return {tuple(tokens[i:i + k]) for i in range(len(tokens) - k + 1)}


def shingle_overlap_pct(doc_shingles: set, source_shingles: set) -> float:
    """% of doc shingles that also appear in the source."""
    if not doc_shingles:
        return 0.0
    return len(doc_shingles & source_shingles) / len(doc_shingles) * 100.0
