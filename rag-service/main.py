"""InLibrary RAG Service — FastAPI server."""

import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from slowapi.errors import RateLimitExceeded
from slowapi import _rate_limit_exceeded_handler

from config import ANTHROPIC_API_KEY
from embedder import embed_query, embed_texts
from vector_store import ensure_collection, upsert_chunks, search, get_collection_info, get_client
from hybrid_search import hybrid_search_citex, llm_rerank_anthropic
from chunker import article_to_chunks, chunk_text
from db import fetch_articles, count_articles, get_connection, fetch_articles_meta
from reference_check import extract_text_from_pdf
from llm import generate_answer
from reference_check import check_references
from security import require_internal_token, limiter
from text_cleaner import clean_for_similarity
from plagiarism_cache import get_cached_result, store_cached_result
from similarity_chunker import hierarchical_chunks, token_set, tokenize_words, make_shingles, shingle_overlap_pct
from similarity_scorer import compute_metrics, verdict_from_metrics, VERDICT_RULES
from pdf_extractor import extract_for_similarity, PdfExtractionError
from bibliography import (build_bibliography, format_citation as bib_format_citation,
                          strip_index_codes, normalize_authors_str, normalize_title)
from citation_import import find_citations_for_text
from starlette.concurrency import run_in_threadpool


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    print("RAG Service starting...")
    ensure_collection()
    try:
        from plagiarism_cache import init_table as _init_plag_cache
        _init_plag_cache()
    except Exception as e:
        print(f"plagiarism_cache init failed (non-fatal): {e}")
    print(f"Anthropic API: {'configured' if ANTHROPIC_API_KEY else 'NOT configured (fallback mode)'}")
    yield
    # Shutdown
    print("RAG Service stopped.")


app = FastAPI(title="CiteX RAG Service", version="1.0.0", lifespan=lifespan)

# Rate limiting (per-IP, sliding window via slowapi)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    # rag-service вызывается только сервер-сайд (Node проксирует), браузер к нему
    # не ходит → CORS не нужен. Не отдаём '*'+credentials (некорректная связка).
    allow_origins=["https://citex.uz"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Models ───

class AskRequest(BaseModel):
    question: str
    article_id: int | None = None  # Optional: search within specific article
    top_k: int = 10
    domain: str | None = None  # law/medicine/economics/general — domain retrieval profile


class AskResponse(BaseModel):
    answer: str
    sources: list[dict]
    took_ms: int


class IndexResponse(BaseModel):
    indexed: int
    chunks: int
    took_ms: int


# ─── RAG Chat ───

MIN_RELEVANCE_SCORE = 0.55

GREETING_PATTERNS = {
    "привет", "здравствуйте", "здравствуй", "добрый день", "добрый вечер",
    "доброе утро", "хай", "hi", "hello", "hey", "салам", "ассалому",
}

GREETING_RESPONSE = (
    "Здравствуйте! Я — научный AI-ассистент CiteX.\n\n"
    "Я могу помочь вам:\n"
    "- Найти информацию по научным статьям\n"
    "- Ответить на вопросы по содержанию публикаций\n"
    "- Подсказать релевантные источники по теме\n\n"
    "Задайте вопрос по интересующей вас научной теме!"
)

HELP_PATTERNS = {"помощь", "help", "что ты умеешь", "что ты можешь", "как пользоваться"}


def _is_greeting(text: str) -> bool:
    t = text.lower().strip().rstrip("!?.,")
    return t in GREETING_PATTERNS or any(t.startswith(g) for g in GREETING_PATTERNS)


def _is_help(text: str) -> bool:
    t = text.lower().strip()
    return any(h in t for h in HELP_PATTERNS)


@app.post("/api/rag/ask", response_model=AskResponse, dependencies=[Depends(require_internal_token)])
@limiter.limit("30/minute")
async def ask_question(request: Request, req: AskRequest):
    """Ask a question — searches articles, generates answer with sources."""
    start = time.time()

    # Handle greetings
    if _is_greeting(req.question):
        return AskResponse(answer=GREETING_RESPONSE, sources=[], took_ms=int((time.time() - start) * 1000))

    if _is_help(req.question):
        return AskResponse(
            answer="Я ищу ответы в базе из {0} научных статей CiteX.\n\n"
                   "Примеры запросов:\n"
                   "- «Влияние климата на сельское хозяйство»\n"
                   "- «Методы машинного обучения в медицине»\n"
                   "- «Педагогические подходы в начальном образовании»\n\n"
                   "Просто напишите ваш вопрос!".format(count_articles()),
            sources=[],
            took_ms=int((time.time() - start) * 1000),
        )

    # 1. Embed the question
    query_vec = embed_query(req.question)

    # 2. Search similar chunks (внутренний top_k увеличен — нужно покрыть 3 коллекции,
    #    после фильтра/дедупа возвращаем req.top_k)
    internal_top_k = max(req.top_k * 4, 20)
    results = search(query_vec, top_k=internal_top_k, article_id=req.article_id)

    # 3. Filter by relevance score
    relevant = [r for r in results if r.get("score", 0) >= MIN_RELEVANCE_SCORE]

    if not relevant:
        return AskResponse(
            answer="По вашему запросу не найдено достаточно релевантных статей в базе CiteX.\n\n"
                   "Попробуйте:\n"
                   "- Переформулировать вопрос\n"
                   "- Использовать ключевые термины из научной области\n"
                   "- Задать более конкретный вопрос",
            sources=[],
            took_ms=int((time.time() - start) * 1000),
        )

    # 4. Dedup СНАЧАЛА — чтобы номера цитат [n] в ответе совпали со списком источников
    seen = set()
    deduped = []
    for r in relevant:
        aid = r.get("article_id") or (r.get("title") or "")[:60]
        if aid in seen:
            continue
        seen.add(aid)
        deduped.append(r)

    # Контекст = ровно те источники, что вернём (цитаты [1..N] выровнены 1:1)
    ctx = deduped[:max(req.top_k, 8)]

    # 5. Генерация ответа на ЭТОМ контексте (LLM или fallback)
    answer = generate_answer(req.question, ctx)

    # 6. Источники = тот же контекст + read_url/PDF (чтобы люди читали)
    sources = []
    for r in ctx:
        _doi = (r.get("doi") or "").replace("https://doi.org/", "").replace("http://doi.org/", "").strip()
        _oa = (r.get("oa_url") or "").strip()
        # Чистка артефактов PDF-экстракции (УДК/коды, должности, "PAGE NO. -",
        # куски заголовка, вклеенные в author) — та же логика, что и в
        # build_bibliography/citation_import, иначе этот эндпоинт (обычный
        # чат-ответ) отдаёт "сырые" мусорные author/title без какой-либо очистки.
        _title = normalize_title(strip_index_codes(r.get("title", "") or ""))
        _authors = normalize_authors_str(strip_index_codes(r.get("authors", "") or ""), _title)
        sources.append({
            "article_id": r.get("article_id"),
            "title": _title,
            "authors": _authors,
            "journal": r.get("journal", ""),
            "doi": r.get("doi", ""),
            "year": r.get("year"),
            "score": round(r.get("score", 0), 4),
            "source_type": r.get("source_type", "article"),
            "case_number": r.get("case_number"),
            "language": r.get("language"),
            "read_url": _oa or (("https://doi.org/" + _doi) if _doi else (r.get("source_url") or "")),
            "pdf_url": _oa,
            "has_pdf": bool(_oa),
        })

    took = int((time.time() - start) * 1000)
    return AskResponse(answer=answer, sources=sources, took_ms=took)


# ─── Search only (no LLM) ───

@app.post("/api/rag/search", dependencies=[Depends(require_internal_token)])
@limiter.limit("60/minute")
async def semantic_search(request: Request, req: AskRequest):
    """Semantic search — relevant chunks (no LLM generation).

    Hybrid dense+BM25 RRF (hybrid_search_citex) when RAG_HYBRID=1 (default),
    dense-only fallback on error or for article-scoped queries. RRF scores are
    tiny (~0.016, not comparable to cosine), so hybrid hits are re-scored on a
    rank-based [0.75..0.99] scale — keeps downstream threshold filters (Node
    searchSemantic keeps score>=0.70) working and preserves rank order."""
    if os.getenv("RAG_HYBRID", "1") == "1" and req.article_id is None:
        try:
            client = get_client()
            hits = await run_in_threadpool(hybrid_search_citex, client, req.question, req.top_k, 50, req.domain)
            if hits:
                n = len(hits)
                # Rank-based band [0.75..0.99] preserves order past the Node score>=0.70 gate.
                # BUT that band alone means EVERY top_k hit passes the gate (floor 0.75 > 0.70),
                # so an off-topic tail survives (the eval's "нерелевантный корпус"). CITEX_RELEVANCE_FLOOR=on
                # additionally uses the RAW RRF relevance: hits whose relevance has collapsed to
                # <CITEX_RELEVANCE_RATIO of the top hit are mapped BELOW 0.70 so the Node filter drops
                # them. Conservative — flat/uniformly-relevant result sets lose nothing.
                floor_on = os.getenv("CITEX_RELEVANCE_FLOOR", "off") == "on"
                ratio_min = float(os.getenv("CITEX_RELEVANCE_RATIO", "0.35"))
                raw = [(h.get("score") or 0.0) for h in hits]
                top = max(raw) if raw else 0.0
                dropped = 0
                for i, h in enumerate(hits):
                    banded = round(0.99 - (i / max(n, 1)) * 0.24, 4)  # 0.99 → ~0.75, rank order
                    if floor_on and top > 0 and (raw[i] / top) < ratio_min:
                        banded = round(0.50 + (raw[i] / top) * 0.14, 4)  # < 0.70 → filtered downstream
                        dropped += 1
                    h["score"] = banded
                if floor_on and dropped:
                    print(f"[search] relevance floor: {dropped}/{n} low-relevance hits pushed below gate")
                return {"results": hits, "total": len(hits), "mode": "hybrid"}
        except Exception as e:
            print(f"[search] hybrid failed → dense fallback: {type(e).__name__}: {e}")
    query_vec = embed_query(req.question)
    results = search(query_vec, top_k=req.top_k, article_id=req.article_id)
    return {"results": results, "total": len(results), "mode": "dense"}


# ─── Bibliography Export (Подбор литературы) ───

class BibliographyRequest(BaseModel):
    topic: str
    aspects: list[str] = []
    keywords: list[str] = []
    research_question: str | None = None
    work_type: str = "article"
    domain: str | None = None
    geo_focus: str | None = None
    period: str = "all"            # 5y / 10y / 20y / all / mixed-70-30
    languages: list[str] = []
    source_types: list[str] = []   # ['article','scholarly','legal_judgment','patent']
    include_patents: bool = False
    count: int = 30
    citation_style: str = "apa7"   # apa7 / gost / chicago / mla / harvard / vancouver
    filter_uz: bool = False        # default: оставляем статьи, но маскируем бренд
                                    # ZiyoNET/UniLibrary в имени журнала


@app.post("/api/rag/bibliography", dependencies=[Depends(require_internal_token)])
@limiter.limit("10/minute")
async def bibliography_endpoint(request: Request, req: BibliographyRequest):
    """Подбор литературы по теме — multi-collection retrieval, фильтры,
    кластеризация по типу + тематическим блокам, все 6 citation styles."""
    start = time.time()
    try:
        # build_bibliography — синхронная и тяжёлая (LLM + сеть). Выносим в
        # threadpool, иначе она блокирует event-loop и морозит ассистента/поиск.
        result = await run_in_threadpool(
            build_bibliography,
            topic=req.topic,
            aspects=req.aspects,
            keywords=req.keywords,
            research_question=req.research_question,
            period=req.period,
            languages=req.languages,
            source_types=req.source_types,
            count=req.count,
            citation_style=req.citation_style,
            domain=req.domain,
            geo_focus=req.geo_focus,
            work_type=req.work_type,
            include_patents=req.include_patents,
            search_func=search,
            embed_func=embed_query,
            enrich_func=fetch_articles_meta,
            filter_uz=req.filter_uz,
        )
        result["took_ms"] = int((time.time() - start) * 1000)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"bibliography err: {e}")


# ─── Citation Import ──────────────────────────────────────────────────────────
class CitationImportRequest(BaseModel):
    text: str                                # тезис / абзац пользователя
    claim_lang: str = "ru"
    citation_style: str = "apa7"
    domain: str | None = None
    source_types: list[str] = []
    languages: list[str] = []
    period: str = "all"
    top_k_per_claim: int = 5
    min_verbatim_words: int = 6
    research_question: str | None = None  # тема/вопрос исследования — смещает ретривер
    # СКРЫВАЕМ бренд ZiyoNET/UniLibrary (mask), статьи НЕ выбрасываем (директива владельца 2026-06-05).
    # mask_uz_journal заменит journal на нейтральную метку («Учебное пособие»/«Диссертация»/«Источник»).
    filter_uz: bool = False


@app.post("/api/rag/citation-import", dependencies=[Depends(require_internal_token)])
@limiter.limit("12/minute")
async def citation_import_endpoint(request: Request, req: CitationImportRequest):
    """Импорт цитат: разбивка текста на claims → поиск evidence в Qdrant →
    verbatim-match для direct_quote / иначе paraphrase + APA citation +
    классификация отношения (supports/qualifies/limits/contradicts/disputes).

    STRICT: НИКОГДА не генерирует direct_quote через LLM. Только дословный
    substring из найденного evidence_text.
    """
    start = time.time()
    if not req.text or len(req.text.strip()) < 10:
        raise HTTPException(status_code=400, detail="text must be at least 10 chars")
    try:
        # Синхронная и тяжёлая (LLM-rerank на каждый claim) — в threadpool,
        # чтобы не блокировать event-loop rag-сервиса.
        result = await run_in_threadpool(
            find_citations_for_text,
            user_text=req.text,
            claim_lang=req.claim_lang,
            citation_style=req.citation_style,
            domain=req.domain,
            source_types=req.source_types,
            languages=req.languages,
            period=req.period,
            search_func=search,
            embed_func=embed_query,
            format_citation_fn=bib_format_citation,
            enrich_func=fetch_articles_meta,
            filter_uz=req.filter_uz,
            top_k_per_claim=req.top_k_per_claim,
            min_verbatim_words=req.min_verbatim_words,
            research_question=req.research_question,
        )
        result["took_ms"] = int((time.time() - start) * 1000)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"citation-import err: {e}")


# ─── Indexing ───

@app.post("/api/rag/index", response_model=IndexResponse, dependencies=[Depends(require_internal_token)])
async def index_articles(offset: int = 0, limit: int = 100):
    """Index a batch of articles from MySQL into Qdrant."""
    start = time.time()

    articles = fetch_articles(offset=offset, limit=limit)
    if not articles:
        return IndexResponse(indexed=0, chunks=0, took_ms=0)

    all_chunks = []
    for article in articles:
        chunks = article_to_chunks(article)
        all_chunks.extend(chunks)

    if not all_chunks:
        return IndexResponse(indexed=len(articles), chunks=0, took_ms=0)

    # Embed all chunks
    texts = [c["text"] for c in all_chunks]
    vectors = embed_texts(texts)

    # Store in Qdrant
    upsert_chunks(all_chunks, vectors)

    took = int((time.time() - start) * 1000)
    return IndexResponse(indexed=len(articles), chunks=len(all_chunks), took_ms=took)


@app.post("/api/rag/index-all", dependencies=[Depends(require_internal_token)])
async def index_all_articles():
    """Index ALL articles from MySQL (runs in batches)."""
    total = count_articles()
    batch_size = 50
    total_chunks = 0
    start = time.time()

    for offset in range(0, total, batch_size):
        articles = fetch_articles(offset=offset, limit=batch_size)
        if not articles:
            break

        all_chunks = []
        for article in articles:
            chunks = article_to_chunks(article)
            all_chunks.extend(chunks)

        if all_chunks:
            texts = [c["text"] for c in all_chunks]
            vectors = embed_texts(texts)
            upsert_chunks(all_chunks, vectors)
            total_chunks += len(all_chunks)

        print(f"Indexed {min(offset + batch_size, total)}/{total} articles ({total_chunks} chunks)")

    took = int((time.time() - start) * 1000)
    return {
        "total_articles": total,
        "total_chunks": total_chunks,
        "took_ms": took,
        "took_human": f"{took / 1000:.1f}s",
    }


# ─── Reference Check ───

@app.post("/api/rag/reference-check", dependencies=[Depends(require_internal_token)])
@limiter.limit("10/minute")
async def reference_check(request: Request, file: UploadFile = File(...)):
    """Check references in uploaded PDF/DOCX for retractions and issues."""
    if not file.filename:
        raise HTTPException(400, "No file uploaded")

    ext = file.filename.lower().split(".")[-1]
    if ext not in ("pdf", "docx"):
        raise HTTPException(400, "Only PDF and DOCX files are supported")

    content = await file.read()
    if len(content) > 50 * 1024 * 1024:  # 50MB limit
        raise HTTPException(400, "File too large (max 50MB)")

    result = await check_references(content, file.filename)
    return result


# ─── Scholarly Indexing (isolated collection) ───

SCHOLARLY_COLLECTION = "inlibrary_scholarly"

class ScholarlyIndexRequest(BaseModel):
    chunks: list[dict]  # [{text, work_id, doi, openalex_id, chunk_type, section_title, evidence_level, source_origin, language, publication_year, source_name}]

@app.post("/api/rag/scholarly-index", dependencies=[Depends(require_internal_token)])
async def scholarly_index(req: ScholarlyIndexRequest):
    """Index scholarly chunks into isolated collection with full payload."""
    from qdrant_client.models import PointStruct
    client = get_client()

    # Ensure collection exists
    collections = [c.name for c in client.get_collections().collections]
    if SCHOLARLY_COLLECTION not in collections:
        from qdrant_client.models import Distance, VectorParams
        dim = get_dimension()
        client.create_collection(
            collection_name=SCHOLARLY_COLLECTION,
            vectors_config=VectorParams(size=dim, distance=Distance.COSINE),
        )

    texts = [c["text"] for c in req.chunks]
    vectors = embed_texts(texts)

    points = []
    for i, (chunk, vector) in enumerate(zip(req.chunks, vectors)):
        pid = abs(hash(f"scholarly_{chunk.get('work_id',0)}_{chunk.get('chunk_type','x')}_{i}")) % (2**63)
        points.append(PointStruct(
            id=pid,
            vector=vector,
            payload={
                "text": chunk["text"],
                "work_id": chunk.get("work_id"),
                "doi": chunk.get("doi", ""),
                "openalex_id": chunk.get("openalex_id", ""),
                "chunk_type": chunk.get("chunk_type", "other"),
                "section_title": chunk.get("section_title", ""),
                "evidence_level": chunk.get("evidence_level", "fulltext"),
                "source_origin": chunk.get("source_origin", "openalex"),
                "language": chunk.get("language", "en"),
                "publication_year": chunk.get("publication_year"),
                "source_name": chunk.get("source_name", ""),
                "title": chunk.get("title", ""),
                "authors": chunk.get("authors", ""),
            },
        ))

    batch_size = 100
    for j in range(0, len(points), batch_size):
        client.upsert(collection_name=SCHOLARLY_COLLECTION, points=points[j:j+batch_size])

    return {"indexed": len(points), "collection": SCHOLARLY_COLLECTION}

@app.get("/api/rag/scholarly-stats")
async def scholarly_stats():
    """Get scholarly collection stats."""
    client = get_client()
    try:
        info = client.get_collection(SCHOLARLY_COLLECTION)
        return {"collection": SCHOLARLY_COLLECTION, "points": info.points_count, "status": info.status.name}
    except Exception:
        return {"collection": SCHOLARLY_COLLECTION, "points": 0, "status": "not_found"}


class ScholarlySearchRequest(BaseModel):
    question: str
    top_k: int = 10
    year_from: int | None = None
    year_to: int | None = None
    source_origin: str | None = None  # openalex, scihub, pmc, pubmed, arxiv
    category: str | None = None
    language: str | None = None


async def _scholarly_search_impl(req: ScholarlySearchRequest):
    """Internal scholarly search — callable from other endpoints without Request."""
    from qdrant_client.models import Filter, FieldCondition, MatchValue, Range

    start = time.time()

    import os as _os
    if _os.getenv("RAG_UNIFIED", "0") == "1":
        return await _scholarly_unified_impl(req, start)

    query_vec = embed_query(req.question)
    client = get_client()

    must_conditions = []
    if req.source_origin:
        must_conditions.append(FieldCondition(key="source_origin", match=MatchValue(value=req.source_origin)))
    if req.category:
        must_conditions.append(FieldCondition(key="category", match=MatchValue(value=req.category)))
    if req.language:
        must_conditions.append(FieldCondition(key="language", match=MatchValue(value=req.language)))
    if req.year_from or req.year_to:
        range_params = {}
        if req.year_from:
            range_params["gte"] = req.year_from
        if req.year_to:
            range_params["lte"] = req.year_to
        must_conditions.append(FieldCondition(key="publication_year", range=Range(**range_params)))

    search_filter = Filter(must=must_conditions) if must_conditions else None

    from qdrant_client.models import SearchParams, QuantizationSearchParams
    results = client.query_points(
        collection_name=SCHOLARLY_COLLECTION,
        query=query_vec,
        query_filter=search_filter,
        limit=req.top_k,
        with_payload=True,
        search_params=SearchParams(
            hnsw_ef=64,
            quantization=QuantizationSearchParams(rescore=True, ignore=False),
        ),
        timeout=15,
    )

    items = []
    for r in results.points:
        items.append({
            "score": round(r.score, 4),
            "text": r.payload.get("text", "")[:500],
            "doi": r.payload.get("doi", ""),
            "title": r.payload.get("title", ""),
            "authors": r.payload.get("authors", ""),
            "publication_year": r.payload.get("publication_year"),
            "source_name": r.payload.get("source_name", ""),
            "source_origin": r.payload.get("source_origin", ""),
            "category": r.payload.get("category", ""),
            "chunk_type": r.payload.get("chunk_type", ""),
            "language": r.payload.get("language", ""),
        })

    took = int((time.time() - start) * 1000)
    return {"results": items, "total": len(items), "took_ms": took}


async def _scholarly_unified_impl(req, start):
    """Scholarly-поиск над единой базой citex_unified (RAG_UNIFIED=1).
    Старая коллекция inlibrary_scholarly слита в citex_unified — берём hybrid (dense+bm25 RRF),
    фильтруем по научным source_type и мапим в scholarly-схему ответа."""
    import asyncio as _aio
    from hybrid_search import hybrid_search_citex
    from vector_store import get_client, _clean_text, _printable_ratio
    client = get_client()
    pool = max(req.top_k * 4, 30)
    hits = await _aio.to_thread(hybrid_search_citex, client, req.question, pool, 50)
    SCH = {"openalex_scholarly", "scholarly", "scihub", "pubmed", "arxiv", "crossref"}
    items = []
    for h in hits:
        st = h.get("source_type", "") or ""
        if st not in SCH:
            continue
        yr = h.get("year")
        if req.year_from and (yr or 0) < req.year_from:
            continue
        if req.year_to and (yr or 9999) > req.year_to:
            continue
        if req.language and h.get("language") and h.get("language") != req.language:
            continue
        if req.source_origin and st != req.source_origin:
            continue
        raw = h.get("text") or ""
        txt = _clean_text(raw)
        if _printable_ratio(raw) < 0.6 or not txt:
            continue
        items.append({
            "score": round(h.get("score", 0) or 0, 4),
            "text": txt[:500],
            "doi": h.get("doi", ""),
            "title": h.get("title", ""),
            "authors": h.get("authors", ""),
            "publication_year": yr,
            "source_name": h.get("journal", ""),
            "source_origin": st,
            "category": st,
            "chunk_type": "",
            "language": h.get("language", ""),
        })
        if len(items) >= req.top_k:
            break
    return {"results": items, "total": len(items), "took_ms": int((time.time() - start) * 1000)}


@app.post("/api/rag/scholarly-search", dependencies=[Depends(require_internal_token)])
@limiter.limit("60/minute")
async def scholarly_search(request: Request, req: ScholarlySearchRequest):
    """Semantic search in scholarly collection (SciHub, OpenAlex, PubMed, arXiv)."""
    return await _scholarly_search_impl(req)


@app.post("/api/rag/scholarly-ask", dependencies=[Depends(require_internal_token)])
@limiter.limit("30/minute")
async def scholarly_ask(request: Request, req: ScholarlySearchRequest):
    """Ask a question using scholarly collection — search + LLM answer."""
    start = time.time()

    # Reuse scholarly search
    search_req = ScholarlySearchRequest(**req.model_dump())
    search_req.top_k = max(req.top_k, 8)
    search_result = await _scholarly_search_impl(search_req)

    import os as _os2
    if _os2.getenv("RAG_UNIFIED", "0") == "1":
        relevant = search_result["results"]  # RRF-score не сравним с cosine-порогом
    else:
        relevant = [r for r in search_result["results"] if r.get("score", 0) >= MIN_RELEVANCE_SCORE]

    if not relevant:
        return AskResponse(
            answer="По вашему запросу не найдено релевантных научных статей в scholarly базе.",
            sources=[], took_ms=int((time.time() - start) * 1000),
        )

    # Dedup СНАЧАЛА → номера цитат [n] совпадают со списком источников
    seen = set()
    ctx = []
    for r in relevant:
        k = (r.get("doi") or "").strip() or (r.get("title") or "")[:60]
        if k in seen:
            continue
        seen.add(k)
        ctx.append(r)
    ctx = ctx[:max(req.top_k, 8)]

    answer = generate_answer(req.question, ctx)

    sources = []
    for r in ctx:
        _doi = (r.get("doi") or "").replace("https://doi.org/", "").replace("http://doi.org/", "").strip()
        sources.append({
            "doi": r.get("doi", ""),
            "title": r.get("title", ""),
            "authors": r.get("authors", ""),
            "journal": r.get("source_name", ""),
            "year": r.get("publication_year"),
            "score": r.get("score", 0),
            "source_origin": r.get("source_origin", ""),
            "read_url": ("https://doi.org/" + _doi) if _doi else "",
            "has_pdf": False,
        })

    took = int((time.time() - start) * 1000)
    return AskResponse(answer=answer, sources=sources, took_ms=took)


# ─── Browser Lane (Bronze OA) ───

class BrowserFetchRequest(BaseModel):
    urls: list[dict]  # [{id, url, doi}]
    batch_size: int = 3

@app.post("/api/rag/bronze-fetch", dependencies=[Depends(require_internal_token)])
async def bronze_fetch(req: BrowserFetchRequest):
    """Fetch PDFs/text from publisher pages using headless browser."""
    from browser_fetch import batch_browser_fetch
    results = await batch_browser_fetch(req.urls, req.batch_size)

    # For successful PDFs, extract text via PyMuPDF
    for r in results:
        if r.get("success") and r.get("pdf_bytes"):
            try:
                text = extract_text_from_pdf(r["pdf_bytes"])
                r["text"] = text
                r["word_count"] = len(text.split()) if text else 0
                del r["pdf_bytes"]  # Don't send binary in JSON
            except Exception as e:
                r["text"] = ""
                r["word_count"] = 0
                r["parse_error"] = str(e)
                if "pdf_bytes" in r:
                    del r["pdf_bytes"]
        elif r.get("pdf_bytes"):
            del r["pdf_bytes"]

    summary = {
        "total": len(results),
        "success": sum(1 for r in results if r.get("success")),
        "with_text": sum(1 for r in results if r.get("text") and len(r.get("text", "")) > 200),
        "failed": sum(1 for r in results if not r.get("success")),
        "methods": {},
    }
    for r in results:
        m = r.get("method", "failed")
        summary["methods"][m] = summary["methods"].get(m, 0) + 1

    return {"results": results, "summary": summary}


# ─── PDF Text Extraction ───

@app.post("/api/rag/extract-pdf", dependencies=[Depends(require_internal_token)])
@limiter.limit("10/minute")
async def extract_pdf(request: Request, file: UploadFile = File(...)):
    """Extract text from uploaded PDF using PyMuPDF."""
    import re

    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "PDF file required")

    pdf_bytes = await file.read()
    if len(pdf_bytes) > 100 * 1024 * 1024:
        raise HTTPException(400, "PDF too large (max 100MB)")

    try:
        text = extract_text_from_pdf(pdf_bytes)
    except Exception as e:
        raise HTTPException(422, f"PDF parse failed: {str(e)}")

    if not text or len(text.strip()) < 50:
        return {"text": "", "word_count": 0, "sections": [], "success": False, "error": "No text extracted"}

    # Detect sections
    section_patterns = [
        (r'\b(abstract)\b', 'abstract'),
        (r'\b(introduction)\b', 'introduction'),
        (r'\b(methods?|methodology)\b', 'methods'),
        (r'\b(results?)\b', 'results'),
        (r'\b(discussion)\b', 'discussion'),
        (r'\b(conclusion)\b', 'conclusion'),
        (r'\b(references?|bibliography)\b', 'references'),
    ]
    sections = []
    for pattern, sec_type in section_patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            sections.append({"type": sec_type, "offset": match.start(), "title": match.group(0)})

    sections.sort(key=lambda s: s["offset"])
    word_count = len(text.split())

    return {
        "text": text,
        "word_count": word_count,
        "sections": sections,
        "success": True,
    }


# ─── Similarity Check (formerly "plagiarism check") ───

# Cosine thresholds mapped to 3 user-facing modes. These are server-side truth
# — the old free-form slider produced different "official" scores for the same
# document, which was methodologically indefensible (see audit 2026-04-21).
SIMILARITY_MODES = {
    "strict":    0.82,  # flags more matches, for quality gates on submissions
    "balanced":  0.88,  # default, what most users should see
    "lenient":   0.94,  # only near-duplicate text
}
DEFAULT_MODE = "balanced"
PLAGIARISM_MATCH_THRESHOLD = SIMILARITY_MODES[DEFAULT_MODE]  # back-compat

# Per-chunk top-K matches to fetch from each collection
PLAGIARISM_TOP_K_PER_COLLECTION = 3
# Max chunks to process from input doc (cap for performance / abuse)
PLAGIARISM_MAX_CHUNKS = 500

# Bump formula_version when the scoring formula changes in a user-visible way.
# Gets stored in the cache key implicitly via model_version and returned in
# responses so reviewers can tell which version produced a historical report.
FORMULA_VERSION = "v3.0"
CORPUS_VERSION = "2026-04-21"  # bump manually on significant corpus changes


def _resolve_threshold(mode: str | None, threshold: float | None) -> tuple[float, str]:
    """Map (mode, raw threshold) → (threshold, mode_name).

    Mode wins if given. Raw threshold is back-compat for old callers and only
    accepted inside the mapped range to prevent absurd values.
    """
    if mode and mode in SIMILARITY_MODES:
        return SIMILARITY_MODES[mode], mode
    if threshold is not None:
        # Clamp to valid mode range to stop abuse (e.g. threshold=0.5 → everything matches)
        t = max(0.80, min(0.98, float(threshold)))
        # Snap to closest mode for reporting
        closest = min(SIMILARITY_MODES.items(), key=lambda kv: abs(kv[1] - t))
        return t, closest[0]
    return SIMILARITY_MODES[DEFAULT_MODE], DEFAULT_MODE


@app.post("/api/rag/plagiarism-check", dependencies=[Depends(require_internal_token)])
@limiter.limit("6/minute")
async def plagiarism_check(
    request: Request,
    file: UploadFile = File(...),
    threshold: float | None = None,
    mode: str | None = None,
    user_id: int | None = None,
):
    """Check uploaded PDF for similarity against InLibrary corpora.

    Pipeline: PDF → text → chunks → embed → Qdrant search (both collections) → group results.
    Returns per-chunk top match + aggregated similarity stats grouped by source paper.
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "PDF file required")

    pdf_bytes = await file.read()
    if len(pdf_bytes) > 50 * 1024 * 1024:
        raise HTTPException(400, "PDF too large (max 50MB)")

    # Resolve mode vs raw threshold (mode wins). Stops legacy callers from
    # submitting absurd thresholds and getting inflated "official" scores.
    resolved_threshold, resolved_mode = _resolve_threshold(mode, threshold)

    # sha256-based cache lookup — key = sha + model + resolved threshold.
    from plagiarism_cache import compute_sha256
    file_sha = compute_sha256(pdf_bytes)
    cached = get_cached_result(file_sha, resolved_threshold)
    if cached:
        cached["cache_hit"] = True
        cached["file_sha256"] = file_sha
        return cached

    start = time.time()
    t0 = time.time()
    try:
        extraction = extract_for_similarity(pdf_bytes)
    except PdfExtractionError as e:
        raise HTTPException(422, str(e))
    except Exception as e:
        raise HTTPException(422, f"PDF parse failed: {str(e)}")
    raw_text = extraction.text
    t_extract = int((time.time() - t0) * 1000)

    if not raw_text or len(raw_text.strip()) < 200:
        raise HTTPException(422, "PDF has too little extractable text (need ≥200 chars)")

    # Strip bibliography + quoted citations + running headers BEFORE chunking.
    # These segments are expected to overlap with the corpus (references are often
    # identical across papers; quotes are attributed) — counting them inflates the
    # similarity score and creates false plagiarism signals.
    t0 = time.time()
    cleaned = clean_for_similarity(raw_text)
    text = cleaned["text"]
    t_clean = int((time.time() - t0) * 1000)

    if not text or len(text.strip()) < 200:
        raise HTTPException(
            422,
            "After excluding bibliography/quotes/boilerplate, too little text remains (need ≥200 chars)",
        )

    # Hierarchical chunking: heading → paragraph → 120-180 word sliding window.
    # Much finer granularity than the old 400-word chunks — precision for
    # paragraph-level plagiarism detection. Chunk objects carry char offsets
    # so we can map matched spans back to the source text.
    t0 = time.time()
    chunk_objs = hierarchical_chunks(text)
    if not chunk_objs:
        raise HTTPException(422, "Could not chunk text")
    if len(chunk_objs) > PLAGIARISM_MAX_CHUNKS:
        chunk_objs = chunk_objs[:PLAGIARISM_MAX_CHUNKS]
    chunks = [c.text for c in chunk_objs]
    t_chunk = int((time.time() - t0) * 1000)

    # Embed all chunks (batch)
    t0 = time.time()
    vectors = embed_texts(chunks)
    t_embed = int((time.time() - t0) * 1000)

    # Search both collections per chunk — PARALLEL via asyncio.gather
    import asyncio as _asyncio
    t0 = time.time()
    client = get_client()

    def _search_one(collection: str, vec, kind: str, idx: int):
        """Sync Qdrant query, returns list of normalized matches with multi-ID."""
        try:
            res = client.query_points(
                collection_name=collection,
                query=vec,
                limit=PLAGIARISM_TOP_K_PER_COLLECTION,
                with_payload=True,
            )
            out = []
            for r in res.points:
                payload = r.payload or {}
                # Collect every identifier we can find — not DOI-only.
                # Reviewers need to cite across journals, preprints, books,
                # conference proceedings: each uses a different ID system.
                ids = {
                    "doi": payload.get("doi") or "",
                    "pmid": payload.get("pmid") or "",
                    "arxiv_id": payload.get("arxiv_id") or payload.get("arxiv") or "",
                    "openalex_id": payload.get("openalex_id") or "",
                    "isbn": payload.get("isbn") or "",
                    "handle": payload.get("handle") or "",
                    "url": payload.get("url") or "",
                }
                # Keep only non-empty
                ids = {k: v for k, v in ids.items() if v}
                # Primary source_id choice: collection-specific fallback chain
                if collection == "inlibrary_articles":
                    source_id = payload.get("article_id")
                    primary_id_type = "internal_id"
                    ids["internal_id"] = source_id
                else:
                    source_id = (
                        payload.get("doi")
                        or payload.get("arxiv_id")
                        or payload.get("pmid")
                        or payload.get("openalex_id")
                        or payload.get("source_id")
                    )
                    primary_id_type = (
                        "doi" if payload.get("doi")
                        else "arxiv" if payload.get("arxiv_id")
                        else "pmid" if payload.get("pmid")
                        else "openalex" if payload.get("openalex_id")
                        else "source_id"
                    )
                out.append({
                    "score": float(r.score),
                    "collection": collection,
                    "source_id": source_id,
                    "primary_id_type": primary_id_type,
                    "identifiers": ids,
                    "title": payload.get("title", ""),
                    "authors": payload.get("authors", ""),
                    "doi": payload.get("doi", ""),
                    "section": payload.get("section") or payload.get("chunk_type", ""),
                    "matched_text": (payload.get("text") or "")[:400],
                    "publication_year": payload.get("publication_year"),
                })
            return out
        except Exception as e:
            print(f"[plagiarism] {collection} search failed for chunk {idx}: {e}")
            return []

    # Build all tasks: per-chunk × 2 collections
    sem = _asyncio.Semaphore(16)  # cap concurrent qdrant queries

    async def _bounded(collection, vec, idx):
        async with sem:
            return await _asyncio.to_thread(_search_one, collection, vec, "x", idx)

    tasks = []
    for idx, vec in enumerate(vectors):
        tasks.append(_bounded("inlibrary_articles", vec, idx))
        tasks.append(_bounded(SCHOLARLY_COLLECTION, vec, idx))
    flat_results = await _asyncio.gather(*tasks)

    # Reassemble per-chunk; precompute token sets once per chunk for the scorer.
    per_chunk_results = []
    matched_count = 0
    sum_top_score = 0.0
    aggregated_sources: dict[str, dict] = {}
    doc_tokens_all: set[str] = set()

    # Compute owned-source set for self-overlap metric (best-effort).
    owned_source_ids: set = set()
    if user_id:
        try:
            conn = get_connection()
            cur = conn.cursor()
            cur.execute(
                "SELECT id FROM articles WHERE submittedBy = %s LIMIT 500",
                (user_id,),
            )
            owned_source_ids = {row[0] for row in cur.fetchall()}
            cur.close()
            conn.close()
        except Exception as e:
            print(f"[similarity] owned-source lookup failed: {e}")

    SHINGLE_K = 7  # 7-word shingles for phrase-overlap detection
    all_matched_phrases: list[dict] = []  # aggregate (phrase, source_title, source_id)

    for idx, chunk_obj in enumerate(chunk_objs):
        chunk_str = chunk_obj.text
        chunk_toks = token_set(chunk_str)
        doc_tokens_all |= chunk_toks

        # Ordered tokens for shingle/phrase-level overlap (preserves word order)
        chunk_word_list = tokenize_words(chunk_str)
        doc_chunk_shingles = make_shingles(chunk_word_list, k=SHINGLE_K)

        a = flat_results[idx * 2]
        s = flat_results[idx * 2 + 1]
        all_matches = a + s
        all_matches.sort(key=lambda m: m["score"], reverse=True)
        top = all_matches[0] if all_matches else None

        is_matched = bool(top and top["score"] >= resolved_threshold)
        if is_matched:
            matched_count += 1
        if top:
            sum_top_score += top["score"]

        # match_type + phrase-level overlap (only for matched chunks)
        match_type = None
        phrase_overlap_pct = 0.0
        chunk_matched_phrases: list[str] = []
        if is_matched and top:
            source_text = top.get("matched_text", "")
            source_toks = token_set(source_text)
            if chunk_toks and source_toks:
                t_overlap = len(chunk_toks & source_toks) / max(len(chunk_toks), 1)
                if t_overlap >= 0.6:
                    match_type = "exact"
                elif t_overlap >= 0.3:
                    match_type = "partial"
                else:
                    match_type = "semantic"

            source_word_list = tokenize_words(source_text)
            source_shingles = make_shingles(source_word_list, k=SHINGLE_K)
            phrase_overlap_pct = shingle_overlap_pct(doc_chunk_shingles, source_shingles)
            common_shingles = doc_chunk_shingles & source_shingles
            for sh in common_shingles:
                phrase = " ".join(sh)
                chunk_matched_phrases.append(phrase)
                all_matched_phrases.append({
                    "phrase": phrase,
                    "source_id": top.get("source_id"),
                    "source_title": top.get("title", ""),
                    "chunk_index": idx,
                })

        per_chunk_results.append({
            "chunk_index": idx,
            "chunk_text": chunk_str[:500],
            "chunk_word_count": chunk_obj.word_count,
            "section_heading": chunk_obj.section_heading,
            "char_start": chunk_obj.char_start,
            "char_end": chunk_obj.char_end,
            "is_matched": is_matched,
            "match_type": match_type,
            "top_match": top,
            "phrase_overlap_pct": round(phrase_overlap_pct, 2),
            "matched_phrases": chunk_matched_phrases[:5],
            "_tokens": chunk_toks,  # consumed by scorer; stripped before caching
        })

        if is_matched and top:
            key = f"{top['collection']}:{top['source_id']}"
            if key not in aggregated_sources:
                aggregated_sources[key] = {
                    "collection": top["collection"],
                    "source_id": top["source_id"],
                    "primary_id_type": top.get("primary_id_type", ""),
                    "identifiers": top.get("identifiers", {}),
                    "title": top["title"],
                    "authors": top["authors"],
                    "publication_year": top.get("publication_year"),
                    "matched_chunks": 0,
                    "max_score": 0.0,
                    "avg_score": 0.0,
                    "_score_sum": 0.0,
                }
            agg = aggregated_sources[key]
            agg["matched_chunks"] += 1
            agg["max_score"] = max(agg["max_score"], top["score"])
            agg["_score_sum"] += top["score"]
            agg["avg_score"] = agg["_score_sum"] / agg["matched_chunks"]

    t_search = int((time.time() - t0) * 1000)

    # 5-metric token-based scoring — the public, reproducible formula.
    metrics = compute_metrics(
        doc_tokens=doc_tokens_all,
        chunk_results=per_chunk_results,
        threshold=resolved_threshold,
        user_id=user_id,
        owned_source_ids=owned_source_ids,
    )
    verdict = verdict_from_metrics(metrics)

    # Finalize aggregated sources
    sources_list = []
    for key, agg in aggregated_sources.items():
        agg.pop("_score_sum", None)
        agg["max_score"] = round(agg["max_score"], 4)
        agg["avg_score"] = round(agg["avg_score"], 4)
        sources_list.append(agg)
    sources_list.sort(key=lambda s: (s["matched_chunks"], s["max_score"]), reverse=True)

    # Strip internal token sets before returning / caching (not JSON-serialisable).
    for c in per_chunk_results:
        c.pop("_tokens", None)

    # Top matched phrases (deduplicated, longest first) — what the user actually
    # sees as "real copy-paste evidence" instead of scattered keywords.
    seen_phrases: set[str] = set()
    top_matched_phrases: list[dict] = []
    for entry in sorted(all_matched_phrases, key=lambda e: -len(e["phrase"])):
        if entry["phrase"] in seen_phrases:
            continue
        seen_phrases.add(entry["phrase"])
        top_matched_phrases.append(entry)
        if len(top_matched_phrases) >= 25:
            break

    total_chunks = len(chunk_objs)
    avg_top_score = round(sum_top_score / total_chunks, 4) if total_chunks else 0.0

    result = {
        "filename": file.filename,
        "file_sha256": file_sha,
        "cache_hit": False,
        "formula_version": FORMULA_VERSION,
        "corpus_version": CORPUS_VERSION,
        "model_version": "e5-small-v1",
        "summary": {
            # New primary metric: token-based overlap, not chunk count.
            "total_overlap_pct": metrics.to_dict()["total_overlap"],
            # Legacy key for backwards compat — same value, renamed for clarity.
            "similarity_pct": metrics.to_dict()["total_overlap"],
            "total_chunks": total_chunks,
            "matched_chunks": matched_count,
            "avg_top_score": avg_top_score,
            "threshold": resolved_threshold,
            "mode": resolved_mode,
            "verdict": verdict,
        },
        "metrics": metrics.to_dict(),
        "verdict_rules": VERDICT_RULES,
        "top_matched_phrases": top_matched_phrases,
        "extraction": {
            "page_count": extraction.page_count,
            "char_count": extraction.char_count,
            "word_count": extraction.word_count,
            "confidence": extraction.confidence,
            "method": extraction.extraction_method,
            "two_column_detected": extraction.two_column_detected,
            "header_footer_lines_removed": extraction.header_footer_lines_removed,
            "was_truncated": extraction.was_truncated,
            "warnings": extraction.warnings,
        },
        "cleaning": {
            "original_word_count": cleaned["original_word_count"],
            "cleaned_word_count": cleaned["cleaned_word_count"],
            "bibliography_stripped": cleaned["bibliography_stripped"],
            "quotes_stripped": cleaned["quotes_stripped"],
            "reduction_pct": cleaned["reduction_pct"],
        },
        "sources": sources_list[:20],
        "chunks": per_chunk_results,
        "timings_ms": {
            "extract": t_extract,
            "clean": t_clean,
            "chunk": t_chunk,
            "embed": t_embed,
            "search": t_search,
            "total": int((time.time() - start) * 1000),
        },
    }
    # Cache for duplicate uploads (same PDF → skip re-run)
    store_cached_result(file_sha, resolved_threshold, result)
    return result


# ─── Plagiarism PDF Report ───

@app.post("/api/rag/plagiarism-report", dependencies=[Depends(require_internal_token)])
@limiter.limit("20/minute")
async def plagiarism_report(request: Request, payload: dict):
    """Generate downloadable PDF report from plagiarism check result.
    Expects body = previously returned JSON from /plagiarism-check.
    """
    from io import BytesIO
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.lib import colors
    from reportlab.platypus import (
        SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
    )
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from fastapi.responses import Response

    # Register Cyrillic-capable font (DejaVu)
    try:
        pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
        pdfmetrics.registerFont(TTFont("DejaVu-Bold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))
        font_name, font_bold = "DejaVu", "DejaVu-Bold"
    except Exception:
        font_name, font_bold = "Helvetica", "Helvetica-Bold"

    summary = payload.get("summary", {})
    sources = payload.get("sources", [])
    chunks = payload.get("chunks", [])
    filename = payload.get("filename", "document.pdf")
    timings = payload.get("timings_ms", {})

    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=15*mm, rightMargin=15*mm, topMargin=15*mm, bottomMargin=15*mm)

    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=styles["Heading1"], fontName=font_bold, fontSize=18, spaceAfter=10)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], fontName=font_bold, fontSize=13, spaceBefore=14, spaceAfter=8, textColor=colors.HexColor("#1f2937"))
    body = ParagraphStyle("body", parent=styles["BodyText"], fontName=font_name, fontSize=10, leading=14)
    small = ParagraphStyle("small", parent=styles["BodyText"], fontName=font_name, fontSize=8, leading=11, textColor=colors.HexColor("#6b7280"))

    elements = []

    elements.append(Paragraph("Отчёт о проверке на плагиат", h1))
    elements.append(Paragraph(f"<b>Файл:</b> {filename}", body))
    elements.append(Paragraph(f"<b>Сгенерировано:</b> {time.strftime('%Y-%m-%d %H:%M:%S')}", body))
    elements.append(Paragraph(f"<b>Сервис:</b> CiteX Plagiarism Check", body))
    elements.append(Spacer(1, 8))

    # Summary table
    verdict = summary.get("verdict", "low")
    verdict_label = {"high": "Высокая схожесть", "medium": "Средняя схожесть", "low": "Низкая схожесть"}.get(verdict, verdict)
    verdict_color = {"high": colors.HexColor("#dc2626"), "medium": colors.HexColor("#d97706"), "low": colors.HexColor("#059669")}.get(verdict, colors.black)

    elements.append(Paragraph("Сводка", h2))
    summary_data = [
        ["Совпадений (% чанков)", f"{summary.get('similarity_pct', 0)}%"],
        ["Совпавших чанков", f"{summary.get('matched_chunks', 0)} / {summary.get('total_chunks', 0)}"],
        ["Средний верхний скор", f"{summary.get('avg_top_score', 0):.4f}"],
        ["Порог", f"{summary.get('threshold', 0)}"],
        ["Уникальных источников", str(len(sources))],
        ["Вердикт", verdict_label],
    ]
    sumtbl = Table(summary_data, colWidths=[60*mm, 100*mm])
    sumtbl.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, -1), font_name, 10),
        ("FONT", (0, 0), (0, -1), font_bold, 10),
        ("FONT", (1, -1), (1, -1), font_bold, 11),
        ("TEXTCOLOR", (1, -1), (1, -1), verdict_color),
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f3f4f6")),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#e5e7eb")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    elements.append(sumtbl)

    # Sources
    if sources:
        elements.append(Paragraph(f"Топ источников ({min(len(sources), 20)})", h2))
        for i, s in enumerate(sources[:20], 1):
            title = (s.get("title") or "Без названия")[:200]
            authors = (s.get("authors") or "")[:200]
            doi = s.get("doi", "")
            mc = s.get("matched_chunks", 0)
            ms = s.get("max_score", 0)
            avs = s.get("avg_score", 0)
            coll = "InLibrary" if s.get("collection") == "inlibrary_articles" else "Scholarly"
            line = f"<b>{i}. [{coll}] {title}</b>"
            elements.append(Paragraph(line, body))
            if authors:
                elements.append(Paragraph(f"  {authors}", small))
            stats = f"  Совпадений: <b>{mc}</b> · Макс. скор: <b>{ms*100:.1f}%</b> · Средний: <b>{avs*100:.1f}%</b>"
            if doi:
                stats += f" · DOI: {doi}"
            elements.append(Paragraph(stats, small))
            elements.append(Spacer(1, 4))

    # Per-chunk matches (only matched ones, max 50)
    matched_chunks = [c for c in chunks if c.get("is_matched")]
    if matched_chunks:
        elements.append(PageBreak())
        elements.append(Paragraph(f"Детализация совпадений ({len(matched_chunks)})", h2))
        for c in matched_chunks[:50]:
            tm = c.get("top_match") or {}
            score_pct = tm.get("score", 0) * 100
            elements.append(Paragraph(
                f"<b>Фрагмент #{c.get('chunk_index')}</b> · {score_pct:.1f}%",
                body
            ))
            elements.append(Paragraph(
                f"<i>Ваш текст:</i> {(c.get('chunk_text') or '')[:600]}",
                body
            ))
            elements.append(Paragraph(
                f"<i>Источник [{tm.get('title', '')[:80]}]:</i> {tm.get('matched_text', '')[:600]}",
                small
            ))
            elements.append(Spacer(1, 8))

    # Footer
    elements.append(Spacer(1, 10))
    elements.append(Paragraph(
        f"Время обработки: {timings.get('total', 0)} мс · "
        f"CiteX Plagiarism Check v1.0",
        small
    ))

    doc.build(elements)
    pdf_bytes = buf.getvalue()
    buf.close()

    safe_name = (filename.rsplit(".", 1)[0] or "document").replace('"', '_')
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="plagiarism-report-{safe_name}.pdf"',
        }
    )


# ─── Catalog Card (ГОСТ 7.1-2003) ───

@app.post("/api/rag/catalog-card", dependencies=[Depends(require_internal_token)])
@limiter.limit("30/minute")
async def catalog_card(request: Request, article: dict):
    """Generate library catalog card PDF (ГОСТ 7.1-2003 formal bibliographic description).
    Format: classical 125x75mm library card with bibliographic description block.
    """
    from io import BytesIO
    from reportlab.lib.pagesizes import A5, A6
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from fastapi.responses import Response

    try:
        pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
        pdfmetrics.registerFont(TTFont("DejaVu-Bold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"))
        pdfmetrics.registerFont(TTFont("DejaVu-Italic", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf"))
        font_name, font_bold, font_italic = "DejaVu", "DejaVu-Bold", "DejaVu-Italic"
    except Exception:
        font_name, font_bold, font_italic = "Helvetica", "Helvetica-Bold", "Helvetica-Oblique"

    # Extract bibliographic fields
    title = article.get("title", "Без названия")
    authors = article.get("authors", []) or []
    author_names = [a.get("name") if isinstance(a, dict) else str(a) for a in authors]
    journal = (article.get("journal") or {}).get("name") or article.get("journalName", "")
    year = ""
    if article.get("publishedAt"):
        try:
            from datetime import datetime
            year = str(datetime.fromisoformat(str(article["publishedAt"]).replace("Z", "+00:00")).year)
        except Exception:
            pass
    volume = article.get("volume", "")
    pages = article.get("pages", "")
    doi = article.get("doi", "")
    issn = article.get("issn", "")
    category = article.get("categoryName", "")
    abstract = (article.get("abstract") or "")[:500]
    keywords = article.get("keywords", []) or []
    article_id = article.get("id")

    # Build UDC/BBK placeholder (can be extended later)
    udk = article.get("udk", "")

    # ─── PDF layout (A5 portrait — readable, but still card-like) ───
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A5,
        leftMargin=10*mm, rightMargin=10*mm, topMargin=10*mm, bottomMargin=10*mm,
        title=f"Каталожная карточка #{article_id}",
    )

    styles = getSampleStyleSheet()
    h_title = ParagraphStyle("h_title", parent=styles["Heading2"], fontName=font_bold, fontSize=11, alignment=0, spaceAfter=5, leading=13)
    h_small = ParagraphStyle("h_small", parent=styles["Normal"], fontName=font_name, fontSize=8, leading=10)
    h_sub = ParagraphStyle("h_sub", parent=styles["Normal"], fontName=font_italic, fontSize=8, leading=10, textColor=colors.HexColor("#555555"))
    h_desc = ParagraphStyle("h_desc", parent=styles["Normal"], fontName=font_name, fontSize=9, leading=12)

    elements = []

    # Top-right UDC block
    top_tbl_data = [[
        Paragraph(f"<b>УДК</b> {udk or '___'}", h_small),
        Paragraph(f"<b>№</b> {article_id or '___'}", h_small),
    ]]
    top_tbl = Table(top_tbl_data, colWidths=[80*mm, 40*mm])
    top_tbl.setStyle(TableStyle([
        ("FONT", (0, 0), (-1, -1), font_name, 8),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    elements.append(top_tbl)
    elements.append(Spacer(1, 4))

    # Authors line (Фамилия И. О., ...)
    def fmt_author_gost(name: str) -> str:
        s = (name or "").strip()
        if not s: return ""
        if "," in s:
            last, first = s.split(",", 1)
            return f"{last.strip()} {_initials(first)}"
        parts = s.split()
        if len(parts) == 1: return parts[0]
        is_cyr = any("\u0400" <= c <= "\u04FF" for c in s)
        if is_cyr:
            return f"{parts[0]} {_initials(' '.join(parts[1:]))}"
        return f"{parts[-1]} {_initials(' '.join(parts[:-1]))}"

    author_line = ", ".join([fmt_author_gost(a) for a in author_names[:3] if a])
    if len(author_names) > 3:
        author_line += " и др."
    if author_line:
        elements.append(Paragraph(f"<b>{author_line}</b>", h_title))

    # Title (main bibliographic description)
    elements.append(Paragraph(title, h_title))

    # Bibliographic description block (ГОСТ order)
    bd_parts = []
    if journal:
        bd_parts.append(f"// {journal}")
    tail = []
    if year: tail.append(year)
    if volume: tail.append(f"Т. {volume}")
    if pages: tail.append(f"С. {pages}")
    if tail: bd_parts.append(". — ".join(tail))
    if bd_parts:
        elements.append(Paragraph(" ".join(bd_parts) + ".", h_desc))

    extra = []
    if doi: extra.append(f"<b>DOI:</b> {doi}")
    if issn: extra.append(f"<b>ISSN:</b> {issn}")
    if extra:
        elements.append(Spacer(1, 3))
        elements.append(Paragraph(" &nbsp;&nbsp;·&nbsp;&nbsp; ".join(extra), h_small))

    # Annotation
    if abstract:
        elements.append(Spacer(1, 6))
        elements.append(Paragraph("<b>Аннотация:</b>", h_small))
        elements.append(Paragraph(abstract, h_sub))

    # Keywords
    if keywords:
        elements.append(Spacer(1, 4))
        kw_str = ", ".join(keywords[:12])
        elements.append(Paragraph(f"<b>Ключевые слова:</b> {kw_str}", h_small))

    # Category
    if category:
        elements.append(Spacer(1, 4))
        elements.append(Paragraph(f"<b>Рубрика:</b> {category}", h_small))

    # Footer
    elements.append(Spacer(1, 10))
    elements.append(Paragraph(
        f"CiteX · каталожная карточка по ГОСТ 7.1-2003 · сгенерировано {time.strftime('%Y-%m-%d')}",
        h_sub
    ))

    doc.build(elements)
    pdf_bytes = buf.getvalue()
    buf.close()

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="catalog-card-{article_id}.pdf"'},
    )


def _initials(name: str) -> str:
    """Convert 'Иван Петрович' → 'И. П.' (also 'John Smith' → 'J. S.')."""
    if not name: return ""
    parts = [p for p in str(name).replace(".", " ").split() if p]
    return " ".join(f"{p[0].upper()}." for p in parts if p)


# ─── Health & Stats ───

@app.get("/api/rag/health")
async def health():
    return {
        "status": "ok",
        "llm": "anthropic" if ANTHROPIC_API_KEY else "fallback",
        "collection": get_collection_info(),
    }


@app.get("/api/rag/stats")
async def stats():
    info = get_collection_info()
    total_articles = count_articles()
    return {
        "articles_in_db": total_articles,
        "chunks_indexed": info.get("points", 0),
        "collection_status": info.get("status", "unknown"),
        "llm_mode": "anthropic" if ANTHROPIC_API_KEY else "fallback",
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("RAG_PORT", "8100"))
    host = os.getenv("RAG_HOST", "0.0.0.0")
    uvicorn.run("main:app", host=host, port=port, reload=True)


from pydantic import BaseModel as _BM
class _HybridReq(_BM):
    question: str
    top_k: int = 10
    fetch_each: int = 50
    rerank: bool = False
    rerank_pool: int = 30


@app.post("/api/rag/hybrid-search", dependencies=[Depends(require_internal_token)])
async def hybrid_search_endpoint(body: _HybridReq):
    from vector_store import get_client
    client = get_client()
    pool = max(body.top_k, body.rerank_pool if body.rerank else body.top_k)
    hits = hybrid_search_citex(client, body.question, top_k=pool, fetch_each=body.fetch_each)
    if body.rerank and hits:
        hits = await llm_rerank_anthropic(body.question, hits, top_k=body.top_k)
    else:
        hits = hits[:body.top_k]
    return {"results": hits, "count": len(hits)}



# ─── Агентный поиск (нейронка «гуляет» по базе) ──────────────────────────────
class _ResearchReq(_BM):
    question: str
    max_rounds: int = 3
    per_query: int = 8


@app.post("/api/rag/research", dependencies=[Depends(require_internal_token)])
async def research_endpoint(body: _ResearchReq):
    """Многораундовый агентный поиск: декомпозиция → retrieval → рефлексия по пробелам →
    доискивание → синтез ответа. Источники с read_url/PDF для чтения."""
    import asyncio
    from agentic_search import agentic_research
    return await asyncio.to_thread(
        agentic_research, body.question, max(1, min(body.max_rounds, 4)), body.per_query)
