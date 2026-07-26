"""Hybrid retrieval (dense + sparse BM25) с RRF fusion и опциональным LLM rerank.

Использование внутри RAG-сервиса: from hybrid_search import hybrid_search
"""
import os, asyncio, json, re, time
from typing import Optional
from qdrant_client.models import SparseVector, Prefetch, FusionQuery, Fusion, SearchParams, QuantizationSearchParams

# Results-aware retrieval: chunks carrying quantitative findings (numbers, CIs, sens/spec/AUC,
# sample sizes) get a small rank boost so the RESULTS chunk — not just the abstract/intro —
# reaches the answer, which metric-table queries need. Kill-switch CITEX_METRIC_BOOST=off.
_METRIC_RE = re.compile(r"sensitivit|specificit|\bAUC\b|\bROC\b|95\s*%|\bp\s*[<=]|\bn\s*=\s*\d|\bOR\b|\bRR\b|\bHR\b|\bCI\b|доверит|чувствительн|специфичн", re.I)

# глобально-ленивые синглтоны (модели тяжёлые)
_dense_model = None
_bm25_model = None

def _get_dense():
    global _dense_model
    if _dense_model is None:
        from sentence_transformers import SentenceTransformer
        _dense_model = SentenceTransformer("intfloat/multilingual-e5-small")
    return _dense_model

def _get_bm25():
    global _bm25_model
    if _bm25_model is None:
        from fastembed import SparseTextEmbedding
        _bm25_model = SparseTextEmbedding("Qdrant/bm25")
    return _bm25_model


def _rrf(rank_lists, k=60):
    """Reciprocal Rank Fusion. rank_lists: list[list[doc_id]] (порядок = rank)."""
    scores = {}
    for lst in rank_lists:
        for rank, doc_id in enumerate(lst):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank + 1)
    return sorted(scores.items(), key=lambda x: -x[1])


# ЕДИНАЯ база всех чанков (dense+bm25+int8-квант). Включается флагом RAG_UNIFIED=1
# ПОСЛЕ завершения миграции migrate_unified.py + верификации. До этого — старый список.
# Прим.: прежний список ссылался на inlibrary_articles / inlibrary_legal_judgments (БЕЗ _v2),
# которых НЕ существует → статьи и юр-приговоры не искались. Единая база это устраняет.
if os.getenv("RAG_UNIFIED", "0") == "1":
    HYBRID_COLLECTIONS = [("citex_unified", "unified")]
else:
    HYBRID_COLLECTIONS = [
        ("inlibrary_articles_v2", "article"),
        ("inlibrary_scholarly_v2", "scholarly"),
        ("inlibrary_legal_judgments_v2", "legal"),
        ("citex_uz", "citex_uz"),
    ]


def _normalize_hit(p, coll, source_type):
    """Унифицированный payload для всех коллекций."""
    pl = p.payload or {}
    # В единой базе source_type живёт в payload каждого чанка; иначе — на уровне коллекции.
    st = pl.get("source_type") or source_type
    text = pl.get("text") or pl.get("chunkText") or ""
    if st in ("citex", "citex_uz"):
        title = pl.get("book_title") or pl.get("title", "")
    else:
        title = pl.get("title", "")
    source_type = st
    return {
        "score": p.score,
        "text": text,
        "title": title,
        "authors": pl.get("authors", ""),
        "journal": pl.get("journal", ""),
        "year": pl.get("year"),
        "doi": pl.get("doi", ""),
        "article_id": pl.get("article_id") or pl.get("workId"),
        "source_url": pl.get("oa_url") or pl.get("book_url", ""),
        "filename": pl.get("book_filename", ""),
        "chunk_idx": pl.get("chunk_idx", 0),
        "collection": coll,
        "source_type": source_type,
        "oa_url": pl.get("oa_url", ""),
        "has_oa": bool(pl.get("has_oa") or pl.get("oa_url")),
        "cited_by": pl.get("cited_by", 0) or 0,
    }


def _query_one_hybrid(client, coll, source_type, dense_vec, sparse_vec, top_k, fetch_each):
    # Retry on transient Qdrant 500 ("retrieve timed out") под I/O-контеншене — короткий backoff.
    for _attempt in range(3):
      try:
        r = client.query_points(
            collection_name=coll,
            prefetch=[
                # hnsw_ef=64: без него Qdrant берёт большой дефолт → dense-prefetch по 25М
                # уходил в таймаут. rescore=False: не дочитывать оригинальные on-disk вектора
                # (int8-квант always_ram достаточно) → тёплый запрос 0.0с вместо 24с. Релевантность та же.
                Prefetch(query=dense_vec, using="dense", limit=fetch_each,
                         params=SearchParams(hnsw_ef=64, quantization=QuantizationSearchParams(rescore=False))),
                Prefetch(query=sparse_vec, using="bm25", limit=fetch_each),
            ],
            query=FusionQuery(fusion=Fusion.RRF),
            # Return the full fused candidate pool (not just top_k) so _dedup_cross_collection can
            # merge MORE of each paper's chunks — the results chunk with the sens/spec/AUC/CI numbers
            # often ranks past top_k and was being dropped, making metric answers unstable
            # (same topic → 25 figures one phrasing, 3 another). Papers are still capped to top_k after.
            limit=max(top_k, fetch_each),
            with_payload=True,
            timeout=25,
        )
        return [_normalize_hit(p, coll, source_type) for p in r.points]
      except Exception as e:
        if _attempt == 2:
            print(f"[hybrid] {coll} err (after retries): {type(e).__name__}: {e}")
            return []
        time.sleep(0.6 * (_attempt + 1))
    return []


def _dedup_cross_collection(hits: list) -> list:
    """Убирает дубли одного и того же документа, попавшего в выдачу из НЕСКОЛЬКИХ
    коллекций (например, одна и та же статья/приговор проиндексированы и в
    inlibrary_articles_v2, и в inlibrary_scholarly_v2/citex_uz). Без этого дедупа
    итоговый список источников мог содержать точную копию блока (напр. источники
    1-5 повторяются как 6-10) — это сдвигает номера [N] у настоящих источников
    дальше по списку и путает цитаты в сгенерированном ответе (номер N указывает
    не на тот источник, что в списке литературы).
    Приоритет ключа: doi > article_id > нормализованный title (первые 80 симв.),
    как в bibliography.dedup(). Вызывается ПОСЛЕ сортировки по релевантности —
    первый встреченный (лучший по score) экземпляр остаётся, поздние дубли отбрасываются.
    """
    # Chunk-granularity fix: a paper usually has SEVERAL chunks in the candidate pool (the
    # abstract/intro chunk ranks top, the results chunk with the sens/spec/AUC numbers ranks
    # lower). The old dedup kept only the top chunk → downstream answers reported "no numeric
    # values in fragment" for metric-table queries. Now: keep one entry per paper (best score,
    # for ordering) but MERGE the text of its other retrieved chunks into that entry's fragment
    # (capped), so the number-bearing chunk's content is available to the gates + generator.
    merge_chunks = os.getenv("CITEX_MERGE_CHUNKS", "on") != "off"
    text_cap = 4000
    seen = {}  # (kind, value) -> index in out
    out = []
    for h in hits:
        doi = (h.get("doi") or "").strip().lower()
        aid = h.get("article_id")
        title_norm = re.sub(r"\W+", "", (h.get("title") or "").strip().lower()[:80])
        keys = []
        if doi:
            keys.append(("doi", doi))
        if aid:
            keys.append(("aid", aid))
        if title_norm:
            keys.append(("title", title_norm))
        hit_idx = next((seen[k] for k in keys if k in seen), None)
        if hit_idx is not None:
            if merge_chunks:
                kept = out[hit_idx]
                extra = (h.get("text") or "").strip()
                if extra and extra[:60] not in kept.get("text", "") and len(kept.get("text", "")) < text_cap:
                    kept["text"] = (kept.get("text", "").rstrip() + "\n… " + extra)[:text_cap]
            continue
        idx = len(out)
        out.append(h)
        for k in keys:
            seen[k] = idx
    return out


def hybrid_search_citex(client, question: str, top_k: int = 20, fetch_each: int = 50, domain: str = None):
    """Hybrid (dense + bm25 sparse) поиск по ВСЕМ коллекциям с гибридом, параллельно через RRF.

    Имя `_citex` оставлено для обратной совместимости — функция теперь покрывает
    inlibrary_articles + inlibrary_scholarly_v2 + inlibrary_legal_judgments + citex_uz.
    """
    from concurrent.futures import ThreadPoolExecutor, as_completed

    dense_vec = _get_dense().encode([f"query: {question}"], normalize_embeddings=True)[0].tolist()
    sparse = next(iter(_get_bm25().query_embed([question])))
    sparse_vec = SparseVector(indices=sparse.indices.tolist(), values=sparse.values.tolist())

    all_results = []
    with ThreadPoolExecutor(max_workers=4) as ex:
        futures = [
            ex.submit(_query_one_hybrid, client, coll, st, dense_vec, sparse_vec, top_k, fetch_each)
            for coll, st in HYBRID_COLLECTIONS
        ]
        for fut in as_completed(futures):
            all_results.extend(fut.result())

    # Ранжирование: релевантность (RRF) главная + лёгкий бустинг OA-fulltext и цитируемости
    # (тай-брейк, не перебивает релевантность). Источники НЕ режем — OA всплывает выше при прочих равных.
    import math
    def _domain_mult(st):
        # Domain profile (soft — reorders, never excludes): for law queries boost legal
        # sources; for non-law queries demote legal (court judgments are noise outside law,
        # this is what pulled irrelevant sources into medical/econ answers in the eval).
        if not domain or domain == "general":
            return 1.0
        if domain == "law":
            return 1.25 if st in ("legal", "citex_uz") else 0.9
        return 0.8 if st == "legal" else 1.0
    metric_on = os.getenv("CITEX_METRIC_BOOST", "on") != "off"
    def _metric_boost(x):
        if not metric_on:
            return 1.0
        t = x.get("text") or ""
        digits = sum(c.isdigit() for c in t)
        return 1.12 if (digits >= 12 or _METRIC_RE.search(t)) else 1.0
    def _boost(x):
        s = x.get("score", 0) or 0
        oa = 1.15 if x.get("has_oa") else 1.0
        cit = 1.0 + min(math.log1p(x.get("cited_by", 0) or 0) / 12.0, 0.10)  # до +10%
        dm = _domain_mult(x.get("source_type"))
        return s * oa * cit * dm * _metric_boost(x)
    all_results.sort(key=_boost, reverse=True)
    all_results = _dedup_cross_collection(all_results)
    return all_results[:top_k]


async def llm_rerank_anthropic(question: str, candidates: list, top_k: int = 10, model: str = "claude-haiku-4.5"):
    """Rerank через Anthropic Claude. Возвращает top_k от наиболее релевантных."""
    import httpx
    api_key = os.getenv("ANTHROPIC_API_KEY", "")
    base = os.getenv("ANTHROPIC_BASE_URL", "https://api.anthropic.com").rstrip("/")
    if not api_key or not candidates:
        return candidates[:top_k]
    snippets = []
    for i, c in enumerate(candidates):
        snippets.append(f"[{i}] {(c.get('title') or '')[:80]} :: {(c.get('text') or '')[:280]}")
    prompt = (f"Question: {question}\n\nCandidates:\n" + "\n".join(snippets) +
              f"\n\nPick the {top_k} most relevant candidates for the question. "
              f"Output ONLY a JSON array of indices, e.g. [3,7,1]. No prose.")
    async with httpx.AsyncClient(timeout=30) as cli:
        resp = await cli.post(f"{base}/v1/messages",
            headers={"x-api-key": api_key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
            json={"model": model, "max_tokens": 256, "messages": [{"role": "user", "content": prompt}]})
        data = resp.json()
        text = (data.get("content") or [{}])[0].get("text", "")
        try:
            start = text.find("["); end = text.rfind("]") + 1
            idxs = json.loads(text[start:end])
            return [candidates[i] for i in idxs if 0 <= i < len(candidates)][:top_k]
        except Exception:
            return candidates[:top_k]
