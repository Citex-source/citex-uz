"""Qdrant vector store operations."""

import time
from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    VectorParams,
    PointStruct,
    Filter,
    FieldCondition,
    MatchValue,
    SearchParams,
    QuantizationSearchParams,
)

from config import QDRANT_HOST, QDRANT_PORT, COLLECTION_NAME, TOP_K, QDRANT_API_KEY
from embedder import get_dimension

_client = None


def get_client() -> QdrantClient:
    global _client
    if _client is None:
        _client = QdrantClient(host=QDRANT_HOST, port=QDRANT_PORT, api_key=QDRANT_API_KEY, https=False, timeout=60)
    return _client


def ensure_collection():
    """Create collection if it doesn't exist. Под RAG_UNIFIED=1 legacy-коллекция
    (COLLECTION_NAME) для поиска не нужна — всё идёт через citex_unified. Стартап НЕ
    должен падать, если имя занято алиасом или коллекции нет (обёрнуто в try)."""
    import os as _os
    client = get_client()
    try:
        if _os.getenv("RAG_UNIFIED", "0") == "1":
            info = client.get_collection("citex_unified")
            print(f"RAG_UNIFIED: citex_unified ok ({info.points_count} points)")
            return
        collections = [c.name for c in client.get_collections().collections]
        try:
            aliases = [a.alias_name for a in (client.get_aliases().aliases or [])]
        except Exception:
            aliases = []
        if COLLECTION_NAME not in collections and COLLECTION_NAME not in aliases:
            dim = get_dimension()
            client.create_collection(
                collection_name=COLLECTION_NAME,
                vectors_config=VectorParams(size=dim, distance=Distance.COSINE),
            )
            print(f"Created collection '{COLLECTION_NAME}' with dim={dim}")
        else:
            info = client.get_collection(COLLECTION_NAME)
            print(f"Collection '{COLLECTION_NAME}' exists: {info.points_count} points")
    except Exception as e:
        print(f"ensure_collection non-fatal: {type(e).__name__}: {e}")


def upsert_chunks(chunks: list[dict], vectors: list[list[float]]):
    """Insert chunks with their embeddings into Qdrant."""
    client = get_client()
    points = []
    for i, (chunk, vector) in enumerate(zip(chunks, vectors)):
        point_id = f"{chunk['article_id']}_{chunk.get('section', 'x')}_{chunk.get('chunk_index', i)}"
        # Qdrant needs int or uuid, hash the string
        pid = abs(hash(point_id)) % (2**63)
        points.append(
            PointStruct(
                id=pid,
                vector=vector,
                payload={
                    "text": chunk["text"],
                    "article_id": chunk["article_id"],
                    "title": chunk["title"],
                    "journal": chunk.get("journal", ""),
                    "authors": chunk.get("authors", ""),
                    "section": chunk.get("section", ""),
                    "doi": chunk.get("doi", ""),
                },
            )
        )

    # Batch upsert (max 100 at a time)
    batch_size = 100
    for j in range(0, len(points), batch_size):
        batch = points[j : j + batch_size]
        client.upsert(collection_name=COLLECTION_NAME, points=batch)

    return len(points)


def search(query_vector: list[float], top_k: int = TOP_K,
           article_id: int | None = None, per_collection: bool = False):
    """Search across articles + scholarly + legal_judgments collections.
    Возвращает unified-payload список, отсортированный по score DESC.

    article_id (если задан) ограничивает поиск только по inlibrary_articles
    (legacy behavior — для article-specific Q&A).

    per_collection=True: сохраняет ВСЕ top_k результаты из каждой коллекции
    (не обрезает суммарно до top_k). Используется bibliography для зарубежных
    источников — иначе они вытесняются inlibrary_articles с высокими scores.
    """
    client = get_client()

    import os as _os
    if _os.getenv("RAG_UNIFIED", "0") == "1":
        return _search_unified(client, query_vector, top_k, article_id, per_collection)

    if article_id is not None:
        # legacy: article-scoped search → только inlibrary_articles
        search_filter = Filter(
            must=[FieldCondition(key="article_id", match=MatchValue(value=article_id))]
        )
        r = client.query_points(
            collection_name=COLLECTION_NAME, query=query_vector,
            query_filter=search_filter, limit=top_k, with_payload=True,
        )
        return [_normalize_article(p) for p in r.points]

    # Multi-collection search
    collections = [
        ("inlibrary_articles", _normalize_article, True),
        ("inlibrary_scholarly", _normalize_scholarly, True),
        ("inlibrary_legal_judgments", _normalize_legal, True),
        ("citex_uz", _normalize_citex_uz, False),
    ]
    all_results = []
    # Use int8 quantized vectors (in RAM) with rescoring on original vectors
    fast_search_params = SearchParams(
        hnsw_ef=64,
        quantization=QuantizationSearchParams(rescore=True, ignore=False),
    )
    plain_search_params = SearchParams(hnsw_ef=64)

    # ★ PARALLEL search across collections (4x speedup от 20s → 5s)
    from concurrent.futures import ThreadPoolExecutor, as_completed
    def _query_one(coll_name, normalizer, use_quant):
        params = fast_search_params if use_quant else plain_search_params
        using = "dense" if coll_name in ("citex_uz", "inlibrary_legal_judgments", "inlibrary_articles") else None
        try:
            kwargs = dict(
                collection_name=coll_name, query=query_vector,
                limit=top_k, with_payload=True,
                search_params=params, timeout=30,
            )
            if using: kwargs["using"] = using
            r = client.query_points(**kwargs)
            items = []
            for p in r.points:
                item = normalizer(p)
                item["collection"] = coll_name
                items.append(item)
            return items
        except Exception as e:
            print(f"[vector_store] search {coll_name} err: {type(e).__name__}: {e}")
            return []
    with ThreadPoolExecutor(max_workers=4) as ex:
        futures = [ex.submit(_query_one, *c) for c in collections]
        for fut in as_completed(futures):
            all_results.extend(fut.result())
    all_results.sort(key=lambda x: x["score"], reverse=True)
    if per_collection:
        return all_results  # не обрезаем
    return all_results[:top_k]


def _normalize_article(p):
    """Schema из inlibrary_articles."""
    return {
        "score": p.score,
        "text": p.payload.get("text", ""),
        "article_id": p.payload.get("article_id"),
        "title": p.payload.get("title", ""),
        "journal": p.payload.get("journal", ""),
        "authors": p.payload.get("authors", ""),
        "section": p.payload.get("section", ""),
        "doi": p.payload.get("doi", ""),
        "source_type": "article",
    }


def _normalize_scholarly(p):
    """Schema из inlibrary_scholarly (PubMed/CrossRef/etc)."""
    return {
        "score": p.score,
        "text": p.payload.get("text", "") or p.payload.get("chunk_text", ""),
        "article_id": p.payload.get("work_id") or p.payload.get("openalex_id"),
        "title": p.payload.get("title", "") or p.payload.get("source_title", ""),
        "journal": p.payload.get("source_name", "") or p.payload.get("journal", ""),
        "authors": p.payload.get("authors", ""),
        "section": p.payload.get("section_title", "") or p.payload.get("chunk_type", ""),
        "doi": p.payload.get("doi", ""),
        "year": p.payload.get("publication_year"),
        "language": p.payload.get("language", ""),
        "openalex_id": p.payload.get("openalex_id"),
        "evidence_level": p.payload.get("evidence_level"),
        "source_origin": p.payload.get("source_origin"),
        "source_type": "scholarly",
    }


def _normalize_legal(p):
    """Schema из inlibrary_legal_judgments (sud.sandi.uz court judgments)."""
    return {
        "score": p.score,
        "text": p.payload.get("chunkText", ""),
        "article_id": f"case_{p.payload.get('caseNumber','?')}",
        "title": p.payload.get("title", "") or f"Дело №{p.payload.get('caseNumber', '?')}",
        "journal": p.payload.get("sourceOrigin", "sud.sandi.uz"),
        "authors": "",
        "section": p.payload.get("chunkType", "") or "court_judgment",
        "doi": "",
        "case_number": p.payload.get("caseNumber"),
        "language": p.payload.get("language", ""),
        "source_path": p.payload.get("sourcePath", ""),
        "source_type": "legal_judgment",
    }




def _normalize_citex_uz(p):
    """Schema из citex_uz (demografiya.uz и др. UZ-источники)."""
    title = p.payload.get("book_title") or p.payload.get("title", "")
    return {
        "score": p.score,
        "text": p.payload.get("text", ""),
        "article_id": p.payload.get("slug") or p.payload.get("book_filename"),
        "title": title,
        "journal": p.payload.get("source", ""),
        "authors": p.payload.get("authors", ""),
        "section": f"chunk_{p.payload.get('chunk_idx', 0)}",
        "doi": "",
        "source_url": p.payload.get("book_url", ""),
        "source_type": "citex_uz",
    }

def get_collection_info():
    """Get collection stats."""
    client = get_client()
    try:
        info = client.get_collection(COLLECTION_NAME)
        return {"name": COLLECTION_NAME, "points": info.points_count, "status": str(info.status)}
    except Exception:
        return {"name": COLLECTION_NAME, "points": 0, "status": "not_created"}


# ───────────────────────── Unified search (RAG_UNIFIED=1) ─────────────────────────
import re as _re
_CTRL_RE = _re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def _clean_text(t):
    """HTML-сущности → символы, срезает control-мусор (плохая PDF-экстракция) и схлопывает пробелы."""
    if not t:
        return ""
    import html as _html
    t = _html.unescape(t)          # &#13; &amp; &lt; → реальные символы
    t = t.replace("\r", " ")
    t = _CTRL_RE.sub(" ", t)
    t = _re.sub(r"\s+", " ", t)
    return t.strip()


def _printable_ratio(t):
    if not t:
        return 1.0
    ok = sum(1 for c in t if c.isprintable() or c in "\n\t ")
    return ok / len(t)


def _normalize_unified(p):
    """citex_unified payload → unified-схема (как у остальных нормалайзеров)."""
    pl = p.payload or {}
    st = pl.get("source_type") or "unified"
    raw = pl.get("text") or pl.get("chunkText") or ""
    if st in ("citex", "citex_uz"):
        title = pl.get("book_title") or pl.get("title", "")
    else:
        title = pl.get("title", "")
    return {
        "score": p.score,
        "text": _clean_text(raw),
        "_raw_ratio": _printable_ratio(raw),
        "article_id": pl.get("article_id") or pl.get("workId"),
        "title": title,
        "journal": pl.get("journal", "") or pl.get("source", ""),
        "authors": pl.get("authors", ""),
        "section": f"chunk_{pl.get('chunk_idx', 0)}",
        "doi": pl.get("doi", ""),
        "year": pl.get("year"),
        "language": pl.get("language", ""),
        "source_url": pl.get("oa_url") or pl.get("book_url", ""),
        "oa_url": pl.get("oa_url", ""),
        "has_oa": bool(pl.get("has_oa") or pl.get("oa_url")),
        "cited_by": pl.get("cited_by", 0) or 0,
        "source_type": st,
    }


def _search_unified(client, query_vector, top_k, article_id=None, per_collection=False):
    """Dense (cosine) KNN по единой базе citex_unified. Именованный вектор 'dense',
    int8-квант (rescore=False → быстро, как в hybrid). Битые чанки (control-символы) выкидываем."""
    from qdrant_client.models import Filter, FieldCondition, MatchValue, SearchParams, QuantizationSearchParams
    params = SearchParams(hnsw_ef=64, quantization=QuantizationSearchParams(rescore=False, ignore=False))
    qfilter = None
    if article_id is not None:
        qfilter = Filter(must=[FieldCondition(key="article_id", match=MatchValue(value=article_id))])
    # Qdrant отдаёт 500 "retrieve timed out" при I/O-контеншене (много параллельных запросов
    # по 80M on-disk — напр. библиография веером). Это ТРАНЗИЕНТНО → короткий backoff + повтор,
    # иначе один спайк роняет весь запрос (симптом «библиография не отвечает»).
    r = None
    for _attempt in range(3):
        try:
            r = client.query_points(
                collection_name="citex_unified", query=query_vector, using="dense",
                query_filter=qfilter, limit=max(top_k * 3, 30), with_payload=True,
                search_params=params, timeout=30,
            )
            break
        except Exception as e:
            if _attempt == 2:
                print(f"[vector_store] unified search err (after retries): {type(e).__name__}: {e}")
                return []
            time.sleep(0.6 * (_attempt + 1))
    if r is None:
        return []
    out = []
    for p in r.points:
        item = _normalize_unified(p)
        ratio = item.pop("_raw_ratio", 1.0)
        if ratio < 0.6 or not item["text"]:
            continue
        item["collection"] = "citex_unified"
        out.append(item)
    out.sort(key=lambda x: x["score"], reverse=True)
    return out if per_collection else out[:top_k]
