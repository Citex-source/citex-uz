"""Multi-metric similarity scoring.

Replaces the old single "similarity_pct = matched_chunks / total_chunks" with
a documented token-based overlap formula + four secondary metrics that let a
human judge decide whether the numbers represent real plagiarism.

Formula (v2):
    total_overlap_pct = |unique_tokens ∩ matched_source_tokens| / |unique_tokens| × 100
    where matched_source_tokens = union of all tokens from chunks that crossed
    the cosine threshold in ANY source.

Metrics:
  - total_overlap        : overall token overlap, including self + cited + bibl.
  - uncited_overlap      : overlap in spans NOT inside quoted citations (approx).
                           (quoted citations are already stripped pre-chunking;
                           this remaining metric tracks what survived.)
  - max_single_source    : overlap with the single highest-matching source.
                           Useful for "one paper copied wholesale" detection.
  - self_overlap         : overlap with content the same user previously
                           submitted (preprint → full article is normal).
  - boilerplate_adjusted : total_overlap minus the contribution of high-frequency
                           academic phrases (methodology, definitions).

Plus a verdict rule set, shown openly in the response so users can audit it.
"""

from dataclasses import dataclass
from typing import Iterable

# Common academic phrases that match nearly every paper. If a match's matched_text
# is dominated by these, discount it from the score. Expandable over time.
BOILERPLATE_PHRASES = [
    "в настоящей работе",
    "в данной статье",
    "в последние годы",
    "целью данной работы",
    "в ходе исследования",
    "в современных условиях",
    "актуальность темы",
    "научная новизна",
    "теоретическая значимость",
    "практическая значимость",
    "it is well known",
    "in recent years",
    "the aim of this",
    "in this paper",
    "in this study",
    "several studies have",
    "the present study",
    "in conclusion",
    "the results show",
]
BOILERPLATE_PHRASES = [p.lower() for p in BOILERPLATE_PHRASES]


@dataclass
class SimilarityMetrics:
    total_overlap: float        # 0..100
    uncited_overlap: float      # 0..100 (currently = total_overlap minus in-chunk quoted leftovers)
    max_single_source: float    # 0..100
    self_overlap: float         # 0..100
    boilerplate_adjusted: float # 0..100
    max_phrase_overlap: float   # 0..100  highest 7-shingle overlap on any single chunk
    phrase_density: float       # 0..100  % of matched chunks where 7-shingle overlap >= 30%

    def to_dict(self) -> dict:
        return {
            "total_overlap": round(self.total_overlap, 2),
            "uncited_overlap": round(self.uncited_overlap, 2),
            "max_single_source": round(self.max_single_source, 2),
            "self_overlap": round(self.self_overlap, 2),
            "boilerplate_adjusted": round(self.boilerplate_adjusted, 2),
            "max_phrase_overlap": round(self.max_phrase_overlap, 2),
            "phrase_density": round(self.phrase_density, 2),
        }


def _token_overlap_pct(doc_tokens: set[str], source_tokens: set[str]) -> float:
    if not doc_tokens:
        return 0.0
    inter = doc_tokens & source_tokens
    return len(inter) / len(doc_tokens) * 100.0


def _is_boilerplate_match(matched_text: str) -> bool:
    """Does this match look like generic academic boilerplate?"""
    if not matched_text:
        return False
    t = matched_text.lower()
    hits = sum(1 for p in BOILERPLATE_PHRASES if p in t)
    # If 2+ generic phrases AND match is short, treat as boilerplate
    return hits >= 2 or (hits >= 1 and len(t) < 200)


def compute_metrics(
    *,
    doc_tokens: set[str],
    chunk_results: list[dict],          # per-chunk, with top_match + tokens
    threshold: float,
    user_id: int | None = None,
    owned_source_ids: set | None = None,  # set of source IDs this user owns
) -> SimilarityMetrics:
    """Aggregate per-chunk results into 7 metrics on document-token basis."""
    if not doc_tokens:
        return SimilarityMetrics(0, 0, 0, 0, 0, 0, 0)
    owned = owned_source_ids or set()

    matched_tokens_all: set[str] = set()
    matched_tokens_self: set[str] = set()
    matched_tokens_boilerplate: set[str] = set()
    per_source_tokens: dict[str, set[str]] = {}
    matched_chunk_count = 0
    max_phrase_overlap = 0.0
    chunks_with_dense_phrase = 0  # phrase_overlap_pct >= 30 — dense phrase reuse

    for c in chunk_results:
        if not c.get("is_matched"):
            continue
        top = c.get("top_match") or {}
        chunk_tokens = c.get("_tokens") or set()  # computed by caller
        if not chunk_tokens:
            continue
        matched_chunk_count += 1
        matched_tokens_all |= chunk_tokens

        source_key = f"{top.get('collection')}:{top.get('source_id')}"
        per_source_tokens.setdefault(source_key, set()).update(chunk_tokens)

        # Phrase-level overlap on this chunk (set by caller in main.py)
        phrase_pct = float(c.get("phrase_overlap_pct") or 0.0)
        if phrase_pct > max_phrase_overlap:
            max_phrase_overlap = phrase_pct
        if phrase_pct >= 30.0:
            chunks_with_dense_phrase += 1

        # Self-overlap (user's own prior work)
        sid = top.get("source_id")
        if sid is not None and sid in owned:
            matched_tokens_self |= chunk_tokens

        # Boilerplate detection
        if _is_boilerplate_match(top.get("matched_text", "")):
            matched_tokens_boilerplate |= chunk_tokens

    total_overlap = _token_overlap_pct(doc_tokens, matched_tokens_all)
    self_overlap = _token_overlap_pct(doc_tokens, matched_tokens_self)

    # Max single source overlap
    max_single = 0.0
    for _, toks in per_source_tokens.items():
        pct = _token_overlap_pct(doc_tokens, toks)
        if pct > max_single:
            max_single = pct

    # Boilerplate-adjusted: subtract tokens that came ONLY from boilerplate matches
    only_boilerplate = matched_tokens_boilerplate - (matched_tokens_all - matched_tokens_boilerplate)
    boilerplate_adj_tokens = matched_tokens_all - only_boilerplate
    boilerplate_adjusted = _token_overlap_pct(doc_tokens, boilerplate_adj_tokens)

    # Uncited overlap: today we strip quotes pre-chunking, so uncited == total.
    uncited_overlap = total_overlap

    # phrase_density: % of matched chunks that have dense phrase reuse
    phrase_density = (chunks_with_dense_phrase / matched_chunk_count * 100.0) if matched_chunk_count else 0.0

    return SimilarityMetrics(
        total_overlap=total_overlap,
        uncited_overlap=uncited_overlap,
        max_single_source=max_single,
        self_overlap=self_overlap,
        boilerplate_adjusted=boilerplate_adjusted,
        max_phrase_overlap=max_phrase_overlap,
        phrase_density=phrase_density,
    )


# ─── Verdict rules (public, documented) ───

# Thresholds chosen conservatively. Bumping "high" requires both total AND at
# least one dense single-source hit — prevents "scattered overlap with 50
# different papers" from triggering high.
VERDICT_RULES = {
    "version": "v3",
    "high": {
        "rule": "(max_phrase_overlap >= 30 AND max_single_source >= 15) OR (uncited_overlap >= 50 AND max_single_source >= 25)",
        "label_ru": "Высокая схожесть — обнаружены совпадающие фразы из одного источника",
        "label_uz": "Yuqori o'xshashlik — bitta manbadan o'xshash iboralar topildi",
    },
    "medium": {
        "rule": "max_phrase_overlap >= 15 OR uncited_overlap >= 20 OR max_single_source >= 12",
        "label_ru": "Средняя схожесть — стоит проверить источники",
        "label_uz": "O'rta o'xshashlik — manbalarni tekshirish tavsiya etiladi",
    },
    "low": {
        "rule": "max_phrase_overlap < 15 AND uncited_overlap < 20 AND max_single_source < 12",
        "label_ru": "Низкая схожесть — совпадения в пределах нормы",
        "label_uz": "Past o'xshashlik — oddiy ilmiy iqtiboslar doirasida",
    },
}


def verdict_from_metrics(m: SimilarityMetrics) -> str:
    """Return 'high' | 'medium' | 'low' using v3 phrase-aware rules.

    v3 distinguishes scattered keyword overlap (low risk) from real
    phrase-level copy-paste (high risk). HIGH requires either a 7-shingle
    overlap >= 30% on at least one chunk paired with a dominant source,
    OR very heavy bag-of-words overlap (>= 50%) from one source.
    """
    if m.max_phrase_overlap >= 30 and m.max_single_source >= 15:
        return "high"
    if m.uncited_overlap >= 50 and m.max_single_source >= 25:
        return "high"
    if m.max_phrase_overlap >= 15 or m.uncited_overlap >= 20 or m.max_single_source >= 12:
        return "medium"
    return "low"
