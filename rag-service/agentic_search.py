"""Агентный поиск — нейронка «гуляет» по базе: многораундовый retrieval с рефлексией по пробелам.
Раунд: поиск по подзапросам → дедуп в пул → LLM смотрит что найдено, выявляет НЕПОКРЫТЫЕ аспекты →
новые подзапросы → доискивает. До max_rounds или пока пул не насыщен. Итог: ответ + источники с read_url/PDF.
"""
import json, re


def _parse_arr(raw):
    if not raw:
        return []
    m = re.search(r"\[.*\]", raw, re.S)
    if not m:
        return []
    try:
        return [str(x).strip() for x in json.loads(m.group(0)) if str(x).strip()]
    except Exception:
        return []


def _read_url(h):
    doi = (h.get("doi") or "").replace("https://doi.org/", "").replace("http://doi.org/", "").strip()
    oa = (h.get("oa_url") or "").strip()
    return oa or (("https://doi.org/" + doi) if doi else (h.get("source_url") or h.get("book_url") or ""))


def _key(h):
    return (h.get("doi") or "").strip().lower() or (h.get("title") or "")[:60].strip().lower()


def agentic_research(question, max_rounds=3, per_query=8, pool_cap=40):
    from vector_store import get_client
    from hybrid_search import hybrid_search_citex
    from llm import complete, generate_answer

    client = get_client()
    pool = {}
    seen_q = set()
    rounds_log = []

    # стартовые подзапросы (LLM-декомпозиция) + сам вопрос
    try:
        from bibliography import decompose_query_llm
        queries = decompose_query_llm(question, n=5) or []
    except Exception:
        queries = []
    queries = [question] + [q for q in queries if q.strip().lower() != question.strip().lower()]

    for rnd in range(max_rounds):
        batch = [q for q in queries if q.lower().strip() not in seen_q][:5]
        if not batch:
            break
        for q in batch:
            seen_q.add(q.lower().strip())
            try:
                hits = hybrid_search_citex(client, q, top_k=per_query)
            except Exception:
                hits = []
            for h in hits:
                k = _key(h)
                if k and k not in pool:
                    pool[k] = h
        rounds_log.append({"round": rnd + 1, "queries": batch, "pool_size": len(pool)})

        if len(pool) >= pool_cap or rnd == max_rounds - 1:
            break

        # рефлексия: какие аспекты НЕ покрыты → новые подзапросы
        titles = [(h.get("title") or "")[:90] for h in list(pool.values())[:25]]
        rprompt = ("Вопрос исследования: " + question + "\n\nУже найдено (заголовки источников):\n" +
                   "\n".join("- " + t for t in titles) +
                   "\n\nПроанализируй покрытие и выяви РЕАЛЬНЫЕ пробелы: какие существенные аспекты вопроса "
                   "ещё НЕ раскрыты — непокрытые методы/подходы, противоположные точки зрения, новейшие работы, "
                   "эмпирика/данные, смежные направления или конкретные подтемы. "
                   "Дай до 3 НОВЫХ точечных поисковых подзапросов (русские И английские термины), "
                   "адресующих именно эти пробелы (не повторяй уже покрытое). "
                   "Ответ строго JSON-массив строк. Если покрытие действительно исчерпывающее — верни [].")
        nq = _parse_arr(complete("Ты — научный исследователь, проводящий систематический обзор литературы; "
                                 "ищешь содержательные пробелы в покрытии темы.", rprompt, 300))
        if not nq:
            break
        queries = nq

    sources = list(pool.values())[:pool_cap]

    # OA-PDF/biblio обогащение финальных источников (реальные ссылки на чтение)
    try:
        from bibliography import enrich_biblio_via_doi
        enrich_biblio_via_doi(sources, limit=min(len(sources), 15))
    except Exception:
        pass

    answer = generate_answer(question, sources[:12])

    out = []
    for h in sources:
        out.append({
            "title": h.get("title", ""), "authors": h.get("authors", ""),
            "year": h.get("year"), "doi": h.get("doi", ""),
            "journal": h.get("journal", ""), "source_type": h.get("source_type", ""),
            "read_url": _read_url(h), "pdf_url": (h.get("oa_url") or ""),
            "has_pdf": bool(h.get("oa_url")), "cited_by": h.get("cited_by", 0) or 0,
            "snippet": (h.get("text") or "")[:300],
        })
    return {"answer": answer, "sources": out, "rounds": rounds_log,
            "total_found": len(out), "queries_explored": sorted(seen_q)}
