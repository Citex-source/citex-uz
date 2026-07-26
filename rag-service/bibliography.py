"""Bibliography Export — формирование списка литературы для научной работы.

Этап 1 MVP:
  - Multi-collection retrieval (через vector_store.search — уже multi-coll)
  - Простая декомпозиция темы (keywords + aspects → N sub-queries)
  - Группировка по source_type
  - APA 7 + BibTeX formatters
  - Без LLM-аннотаций (берём первое предложение chunk_text как аннотацию)

Этап 2 (TODO):
  - LLM-decompose темы (через AIMETRO в Express слое)
  - LLM-аннотации
  - Все 6 citation styles
  - Word/Excel/PDF export
  - DOI live-validation
"""
from __future__ import annotations
import re
from datetime import datetime
from collections import defaultdict


# ── decompose ────────────────────────────────────────────────────────────────
GEO_BOOSTS = {
    "uz":  ["Узбекистан", "Uzbekistan", "Tashkent", "Самарканд"],
    "ca":  ["Центральная Азия", "Central Asia"],
    "ru":  ["Россия", "Russia"],
    "eu":  ["Европа", "Europe", "EU"],
    "us":  ["США", "USA", "United States"],
    "tr":  ["Турция", "Turkey"],
    "cn":  ["Китай", "China"],
    "world": [],
}


def decompose_query(topic: str, aspects: list[str], keywords: list[str],
                    research_question: str | None = None,
                    domain: str | None = None,
                    geo_focus: str | None = None) -> list[str]:
    """Декомпозиция темы на N sub-queries с учётом domain и geo_focus.

    Если есть domain (право/медицина/etc) — добавляем как контекст-слово.
    Если есть geo_focus — добавляем "по Узбекистану / Central Asia / ..." sub-query.
    """
    queries = [topic.strip()]
    if research_question and research_question.strip():
        queries.append(research_question.strip())
    # Domain как контекст: "тема в области ..."
    if domain and domain.strip() and domain.strip().lower() not in ("all", "any", "общая"):
        queries.append(f"{topic} {domain}")
    # Geo focus как отдельный subquery: "тема в Узбекистане"
    geo_terms = GEO_BOOSTS.get((geo_focus or "world").lower(), [])
    for term in geo_terms[:2]:
        queries.append(f"{topic} {term}")
    # Каждый аспект = отдельный sub-query
    for asp in aspects[:7]:
        a = asp.strip()
        if a and len(a) > 2:
            queries.append(f"{topic} {a}")
    # Ключевые слова комбинируются по 2-3 в один query
    if keywords:
        kws = [k.strip() for k in keywords if k.strip()]
        for i in range(0, min(len(kws), 9), 3):
            queries.append(" ".join(kws[i:i + 3]))
    # Дедуп
    seen = set()
    out = []
    for q in queries:
        ql = q.lower().strip()
        if ql and ql not in seen:
            seen.add(ql)
            out.append(q)
    # LLM-диверсификация когда пользователь не задал aspects/keywords (узкое покрытие)
    if (os.environ.get("BIB_LLM_DECOMPOSE", "on").lower() == "on"
            and not aspects and not keywords and len(out) <= 2):
        try:
            for q in decompose_query_llm(topic, research_question, domain, geo_focus, n=6):
                ql = q.lower().strip()
                if ql and ql not in seen:
                    seen.add(ql)
                    out.append(q)
        except Exception as e:
            print(f"[bibliography] llm decompose err: {e}")
        if len(out) <= 1:  # LLM недоступен → эвристическая диверсификация
            for _f in ("обзор современное состояние", "методы и подходы",
                       "применение и результаты", "проблемы и перспективы", "сравнительный анализ"):
                _q = f"{topic} {_f}"
                if _q.lower() not in seen:
                    seen.add(_q.lower()); out.append(_q)
    return out[:12]


def decompose_query_llm(topic: str, research_question=None, domain=None,
                        geo_focus=None, n: int = 6) -> list:
    """LLM-декомпозиция темы на разнообразные подзапросы (аспекты, синонимы, англо-варианты).
    Возвращает [] при любой ошибке — вызывающий падает обратно на эвристику."""
    try:
        from llm import complete
    except Exception:
        return []
    sysp = ("Ты — методолог научного поиска для систематического обзора литературы. "
            "Разложи исследовательскую тему на разнообразные поисковые подзапросы для ИСЧЕРПЫВАЮЩЕГО "
            "извлечения релевантной литературы из мультиязычного академического корпуса (RU/EN/UZ). "
            "Покрой грани темы: теоретические основы и определения; методы, модели и подходы; "
            "эмпирические результаты и данные; сравнение подходов и научные споры; ограничения и критика; "
            "новейшие достижения; смежные и пограничные направления. "
            "Используй ТОЧНУЮ научную терминологию + ключевые синонимы + ОБЯЗАТЕЛЬНО англоязычные эквиваленты терминов "
            "(корпус мультиязычный, англотермины расширяют покрытие). "
            "Каждый подзапрос — самостоятельный осмысленный научный запрос, НЕ дубль и НЕ подстрока темы. "
            "Ответ — СТРОГО JSON-массив строк, без пояснений и markdown.")
    ctx = f"Тема: {topic}"
    if research_question and str(research_question).strip():
        ctx += f"\nИсследовательский вопрос: {research_question}"
    if domain and str(domain).strip():
        ctx += f"\nОбласть знания: {domain}"
    if geo_focus and str(geo_focus).lower() not in ("", "world"):
        ctx += f"\nГео-фокус: {geo_focus}"
    ctx += f'\n\nСгенерируй {n} подзапросов. Формат: ["подзапрос 1", "подзапрос 2", ...]'
    raw = complete(sysp, ctx, max_tokens=700)
    if not raw:
        return []
    m = re.search(r"\[.*\]", raw, re.S)
    if not m:
        return []
    try:
        arr = json.loads(m.group(0))
        return [str(x).strip() for x in arr if str(x).strip()][:n]
    except Exception:
        return []


# ── Crossref enrichment ─────────────────────────────────────────────────────
import json
import os
import urllib.request, urllib.parse, urllib.error
from concurrent.futures import ThreadPoolExecutor

def _crossref_lookup(title: str, author: str = "") -> dict:
    """Bibliographic lookup via Crossref REST (без auth, лимит ~50 req/sec)."""
    if not title or len(title) < 8:
        return {}
    try:
        params = {"query.bibliographic": title[:200], "rows": 3}
        if author:
            params["query.author"] = author[:120]
        url = "https://api.crossref.org/works?" + urllib.parse.urlencode(params)
        req = urllib.request.Request(url, headers={
            "User-Agent": "inlibrary/1.0 (mailto:admin@citex.uz)",
        })
        with urllib.request.urlopen(req, timeout=3) as r:
            data = json.loads(r.read().decode("utf-8", "ignore"))
        items = (data.get("message") or {}).get("items") or []
        if not items: return {}
        # Best item: highest score. Crossref relevance: 30-50 = слабо, 100+ = точно.
        # Берём >= 25 — обычные тематические статьи пробивают, мусор отсекается.
        it = items[0]
        if (it.get("score") or 0) < 25: return {}
        out = {}
        if it.get("DOI"): out["doi"] = it["DOI"]
        if it.get("title"): out["title_canonical"] = it["title"][0] if isinstance(it["title"], list) else it["title"]
        # Year
        for key in ("published-print", "published-online", "issued"):
            p = it.get(key) or {}
            parts = p.get("date-parts") or [[]]
            if parts and parts[0]:
                out["year"] = parts[0][0]; break
        # Journal
        cont = it.get("container-title") or []
        if isinstance(cont, list) and cont: out["journal"] = cont[0]
        # Authors
        a = it.get("author") or []
        if a:
            names = []
            for x in a[:5]:
                fn = x.get("family") or ""
                gn = x.get("given") or ""
                if fn:
                    names.append((f"{gn} {fn}").strip() if gn else fn)
            if names: out["authors_from_crossref"] = ", ".join(names)
        # ISSN
        if it.get("ISSN"): out["issn"] = (it["ISSN"] or [None])[0]
        # Том / выпуск / страницы
        if it.get("volume"): out["volume"] = str(it["volume"])
        if it.get("issue"): out["issue"] = str(it["issue"])
        if it.get("page"): out["pages"] = str(it["page"])
        return out
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError, Exception):
        return {}


def enrich_via_crossref(sources: list[dict], limit: int = 12) -> list[dict]:
    """Дообогащает первые N источников через Crossref API для тех, у кого нет DOI.
    Параллельно через ThreadPool, max=4 worker. Не модифицирует source если score<80."""
    if not sources:
        return sources
    targets = []
    for i, s in enumerate(sources[:limit]):
        if (s.get("doi") or "").strip():
            continue
        title = s.get("title") or ""
        if len(title) < 8:
            continue
        author = (s.get("authors") or "").split(",")[0].strip()
        targets.append((i, title, author))
    if not targets:
        return sources
    with ThreadPoolExecutor(max_workers=10) as ex:
        futures = {ex.submit(_crossref_lookup, t, a): i for (i, t, a) in targets}
        for fut in futures:
            i = futures[fut]
            try:
                cr = fut.result(timeout=4)
            except Exception:
                cr = {}
            if not cr:
                continue
            s = sources[i]
            if cr.get("doi") and not s.get("doi"):
                s["doi"] = cr["doi"]
            if cr.get("year") and not s.get("year"):
                s["year"] = cr["year"]
            if cr.get("journal") and not s.get("journal"):
                s["journal"] = cr["journal"]
            if cr.get("authors_from_crossref") and not s.get("authors"):
                s["authors"] = cr["authors_from_crossref"]
            if cr.get("issn") and not s.get("issn"):
                s["issn"] = cr["issn"]
            for _bf in ("volume", "issue", "pages"):
                if cr.get(_bf) and not s.get(_bf):
                    s[_bf] = cr[_bf]
            s["_crossref_enriched"] = True
    return sources


def _crossref_by_doi(doi: str) -> dict:
    """Точный bibliographic-lookup по DOI (crossref /works/{doi}): том/выпуск/страницы/ISSN/журнал."""
    doi = (doi or "").replace("https://doi.org/", "").replace("http://doi.org/", "").strip()
    if not doi:
        return {}
    try:
        url = "https://api.crossref.org/works/" + urllib.parse.quote(doi, safe="")
        req = urllib.request.Request(url, headers={"User-Agent": "inlibrary/1.0 (mailto:admin@citex.uz)"})
        with urllib.request.urlopen(req, timeout=5) as r:
            data = json.loads(r.read().decode("utf-8", "ignore"))
        it = data.get("message") or {}
        out = {}
        if it.get("volume"): out["volume"] = str(it["volume"])
        if it.get("issue"): out["issue"] = str(it["issue"])
        if it.get("page"): out["pages"] = str(it["page"])
        if it.get("ISSN"): out["issn"] = (it["ISSN"] or [None])[0]
        cont = it.get("container-title") or []
        if isinstance(cont, list) and cont:
            out["journal_canonical"] = cont[0]
        return out
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError, Exception):
        return {}


def _unpaywall_by_doi(doi: str) -> dict:
    """Unpaywall: бесплатный ЛЕГАЛЬНЫЙ OA-PDF по DOI (best_oa_location). Чтобы люди реально читали."""
    doi = (doi or "").replace("https://doi.org/", "").replace("http://doi.org/", "").strip()
    if not doi:
        return {}
    try:
        url = "https://api.unpaywall.org/v2/" + urllib.parse.quote(doi, safe="") + "?email=admin@citex.uz"
        req = urllib.request.Request(url, headers={"User-Agent": "inlibrary/1.0 (mailto:admin@citex.uz)"})
        with urllib.request.urlopen(req, timeout=4) as r:
            data = json.loads(r.read().decode("utf-8", "ignore"))
        loc = data.get("best_oa_location") or {}
        pdf = loc.get("url_for_pdf") or loc.get("url")
        return {"oa_url": pdf} if pdf else {}
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, json.JSONDecodeError, Exception):
        return {}


def enrich_biblio_via_doi(sources: list, limit: int = 30) -> list:
    """По DOI дозаполняет: (1) volume/issue/pages/issn (crossref) и (2) OA-PDF (unpaywall),
    чтобы у людей были реальные ссылки на чтение. Параллельно, не трогает заполненное."""
    pool = list(enumerate(sources[:limit]))
    # crossref: том/выпуск/страницы
    cr_targets = [i for i, s in pool if (s.get("doi") or "").strip() and not (s.get("volume") or s.get("pages"))]
    if cr_targets:
        with ThreadPoolExecutor(max_workers=10) as ex:
            futs = {ex.submit(_crossref_by_doi, sources[i].get("doi", "")): i for i in cr_targets}
            for fut in futs:
                i = futs[fut]
                try: cr = fut.result(timeout=4)
                except Exception: cr = {}
                if not cr: continue
                s = sources[i]
                for bf in ("volume", "issue", "pages", "issn"):
                    if cr.get(bf) and not s.get(bf):
                        s[bf] = cr[bf]
    # unpaywall: бесплатный OA-PDF тем, у кого DOI есть, а oa_url нет
    if os.environ.get("BIB_OA_ENRICH", "on").lower() == "on":
        oa_targets = [i for i, s in pool if (s.get("doi") or "").strip() and not (s.get("oa_url") or "").strip()]
        if oa_targets:
            with ThreadPoolExecutor(max_workers=10) as ex:
                futs = {ex.submit(_unpaywall_by_doi, sources[i].get("doi", "")): i for i in oa_targets}
                for fut in futs:
                    i = futs[fut]
                    try: up = fut.result(timeout=4)
                    except Exception: up = {}
                    if up.get("oa_url"):
                        sources[i]["oa_url"] = up["oa_url"]
                        sources[i]["has_oa"] = True
    return sources


# ── enrichment / UZ filter ───────────────────────────────────────────────────
def enrich_with_meta(sources: list[dict], meta_by_aid: dict[int, dict]) -> list[dict]:
    """Merge SQL meta (year, abstract, volume, pages, doi, authors_list) into
    Qdrant search results. Only fills empty fields — never overrides values
    that were already present in the payload.
    """
    if not meta_by_aid:
        return sources
    for s in sources:
        aid = s.get("article_id")
        if not isinstance(aid, int):
            continue
        meta = meta_by_aid.get(aid)
        if not meta:
            continue
        if not s.get("year") and meta.get("year"):
            s["year"] = meta["year"]
        if not s.get("doi") and meta.get("doi"):
            s["doi"] = meta["doi"]
        if not s.get("volume") and meta.get("volume"):
            s["volume"] = meta["volume"]
        if not s.get("pages") and meta.get("pages"):
            s["pages"] = meta["pages"]
        if not s.get("journal") and meta.get("journal_name"):
            s["journal"] = meta["journal_name"]
        if not s.get("authors") and meta.get("authors_list"):
            s["authors"] = ", ".join(meta["authors_list"])
        if meta.get("abstract"):
            s["abstract"] = meta["abstract"]
        if meta.get("publication_type"):
            s["publication_type"] = meta["publication_type"]
        if meta.get("journal_id") is not None:
            s["_journal_id"] = meta["journal_id"]
        if meta.get("is_uz_source"):
            s["_is_uz"] = True
        if meta.get("slug"):
            s["_slug"] = meta["slug"]
    return sources


UZ_JOURNAL_NAME_MARKERS = (
    "ziyonet", "ziyo net", "unilibrary", "uni library",
    "учебная литература", "диссертации и авторефераты", "учебная-литература",
)


def _is_uz_by_journal_name(s: dict) -> bool:
    """Catches orphan Qdrant points where Qdrant payload contains journal='ZiyoNET'
    or similar but the article record in MySQL is missing (so the journalId-based
    enrichment can't tag it as UZ).
    """
    name = (s.get("journal") or "").lower().strip()
    if not name:
        return False
    return any(m in name for m in UZ_JOURNAL_NAME_MARKERS)


def filter_uz_sources(sources: list[dict]) -> list[dict]:
    """Drop sources tagged as Ziyonet/UniLibrary either by:
      • MySQL journalId ∈ {587..596, 612..615}   (set via enrich → `_is_uz`)
      • Qdrant `journal` string matches a UZ-source marker
    """
    return [s for s in sources
            if not s.get("_is_uz") and not _is_uz_by_journal_name(s)]


# Подмена имени журнала: ZiyoNET / UniLibrary → нейтральное по типу.
# Сами статьи остаются в выдаче, но в библиографической записи источник
# обозначен как «Учебное пособие», «Диссертация» и т.д. — без отсылки к платформе.
PUB_TYPE_LABEL = {
    "textbook":      "Учебное пособие",
    "dissertation":  "Диссертация",
    "monograph":     "Монография",
    "student_work":  "Студенческая работа",
    "article":       "Научная статья",
    "other":         "Источник",
}


def mask_uz_journal(s: dict) -> None:
    """Если источник — UZ-платформа, перезаписываем `journal` нейтральной меткой
    (на основе publicationType). Чтобы в библиографии не светились бренды
    ZiyoNET / UniLibrary / "Учебная литература" / "Диссертации и авторефераты".
    """
    if not (s.get("_is_uz") or _is_uz_by_journal_name(s)):
        return
    pt = (s.get("publication_type") or "").lower()
    s["journal"] = PUB_TYPE_LABEL.get(pt, "Источник")
    s["_uz_masked"] = True   # для дебага/UI, не для конечного юзера


# ── filters ──────────────────────────────────────────────────────────────────
def filter_by_period(sources: list[dict], period: str) -> list[dict]:
    """period: 5y / 10y / 20y / all / mixed-70-30"""
    if not period or period == "all":
        return sources
    now = datetime.now().year
    cutoffs = {"5y": now - 5, "10y": now - 10, "20y": now - 20}
    if period in cutoffs:
        cutoff = cutoffs[period]
        return [s for s in sources if (s.get("year") or now) >= cutoff]
    if period.startswith("mixed-"):
        # 70% свежих + 30% классических
        try:
            parts = period.split("-")
            recent_pct = int(parts[1]) / 100
        except Exception:
            recent_pct = 0.7
        recent = [s for s in sources if (s.get("year") or 0) >= now - 5]
        classic = [s for s in sources if (s.get("year") or 0) < now - 5]
        n_recent = int(len(sources) * recent_pct)
        return recent[:n_recent] + classic[:len(sources) - n_recent]
    return sources


_CYR_RE = re.compile(r"[А-Яа-яЁё]")
_UZ_LATIN_MARKERS = ("oʻ", "gʻ", "ʻ", "qish", "tashk", "uzbek")


def _detect_language(s: dict) -> str:
    """Heuristic lang detection: explicit payload → Cyrillic → uz-markers → en."""
    lang = (s.get("language") or "").lower().strip()
    if lang:
        return lang[:2]
    text = " ".join([s.get("title") or "", (s.get("text") or "")[:300],
                     s.get("journal") or ""])
    if _CYR_RE.search(text):
        return "ru"
    low = text.lower()
    if any(m in low for m in _UZ_LATIN_MARKERS):
        return "uz"
    return "en"


def filter_by_language(sources: list[dict], languages: list[str]) -> list[dict]:
    """Filter by language. "all" disables. Uses payload.language if present,
    otherwise falls back to text-based heuristic so article-type points (which
    don't carry `language` in payload) aren't all dropped."""
    if not languages:
        return sources
    langs = {l.lower()[:2] for l in languages}
    if "all" in langs:
        return sources
    out = []
    for s in sources:
        lang = _detect_language(s)
        if lang in langs:
            out.append(s)
    return out


def filter_by_source_type(sources: list[dict], allowed: list[str]) -> list[dict]:
    if not allowed:
        return sources
    return [s for s in sources if s.get("source_type") in allowed]


# ── dedup ────────────────────────────────────────────────────────────────────
def dedup(sources: list[dict]) -> list[dict]:
    """Дедуп по DOI > article_id > title-hash."""
    seen_doi, seen_aid, seen_title = set(), set(), set()
    out = []
    for s in sources:
        doi = (s.get("doi") or "").strip().lower()
        if doi and doi in seen_doi:
            continue
        aid = s.get("article_id")
        if aid and aid in seen_aid:
            continue
        t = (s.get("title") or "").strip().lower()[:80]
        th = re.sub(r"\W+", "", t)
        if th and th in seen_title:
            continue
        if doi: seen_doi.add(doi)
        if aid: seen_aid.add(aid)
        if th:  seen_title.add(th)
        out.append(s)
    return out


# ── cluster ──────────────────────────────────────────────────────────────────
CLUSTER_NAMES = {
    "article":         "Статьи inLibrary",
    "scholarly":       "Зарубежные публикации",
    "legal_judgment":  "Судебная практика",
    "legal_normative": "Нормативно-правовые акты",
    "patent":          "Патенты",
    "book":            "Монографии",
}


def cluster(sources: list[dict]) -> dict[str, list[dict]]:
    out = defaultdict(list)
    for s in sources:
        st = s.get("source_type", "article")
        cluster_key = CLUSTER_NAMES.get(st, st)
        out[cluster_key].append(s)
    return dict(out)


# ── authors normalization (anti-noise) ──────────────────────────────────────
# Должности и звания, которые попадают в поле author из плохого парсинга PDF.
_AUTHOR_NOISE_PATTERNS = [
    r"\bпрофессор\b", r"\bдоцент\b", r"\bстарший\s+преподаватель\b",
    r"\bассистент\b", r"\bаспирант\b", r"\bсоискатель\b",
    r"\bд\.?\s*ю\.?\s*н\.?\b", r"\bк\.?\s*ю\.?\s*н\.?\b",
    r"\bд\.?\s*э\.?\s*н\.?\b", r"\bк\.?\s*э\.?\s*н\.?\b",
    r"\bd\.?\s*sc\.?\b", r"\bph\.?\s*d\.?\b", r"\bm\.?\s*sc\.?\b",
    r"\bPhD\b", r"\bMD\b", r"\bMBA\b",
    r"\b(доктор|кандидат)\s+\w+\s+наук\b",
    r"\b(university|университет|академи[яи]|institute|институт)\b[^,;]{0,80}",
    r"\bRepublic of\s+[A-Z][a-z]+\b",
    r"\bRespublika\s+\w+\b",
    r"\b\d{4,5}\b",                              # postal codes
    r"\b[A-Z]{2,5}\d{2,}\b",                     # codes like CLC-,
    r"\bO\s+CLC\s*[-—]+\b",                      # явный артефакт
    # Артефакты PDF-заголовков/колонтитулов локальных (CiteX) статей, попадающие
    # в author при плохом парсинге: номер страницы, штампы "submitted"/"citation",
    # роль в дипломной работе, название конференции — всё это НЕ имя автора.
    r"\bpage\s*no\.?\s*[-–—]*",                          # "PAGE NO. -"
    r"\bsubmit+ed\s+(?:january|february|march|april|may|june|july|august|"
    r"september|october|november|december)\.?\s*\d{0,4}\b",  # "SUBMITED October"
    r"\bcitation\b[^,;]{0,40}",                          # "CITATION Fergana"
    r"\bstudent\s*:\s*",                                  # "Student:"
    r"\bscientific\s*[-\s]?\s*adviser\s*:\s*",           # "Scientificadviser:" / "Scientific adviser:"
    r"\bscientific\s*[-\s]?\s*advisor\s*:\s*",
    r"\bteacher\s+of\b[^,;]{0,60}",                       # "Teacher of ..."
    r"\bilm[- ]fan\s+va\s+innovatsiya\b[^,;]{0,80}",      # UZ conference name fragment
    r"\bilmiy[- ]amaliy\s+konferensiyasi\b[^,;]{0,80}",
    r"^[,\s\-]+|[,\s\-]+$",                      # leading/trailing punct
]
_AUTHOR_NOISE_RE = re.compile("|".join(_AUTHOR_NOISE_PATTERNS),
                              flags=re.IGNORECASE)

# Слова в author которые означают «не автор, а структурная подпись»
_AUTHOR_DROP_TOKENS = {
    "anonymous", "anon", "автор", "author", "редактор", "editor",
    "ed", "eds", "пер", "пер.", "trans", "et al", "и др",
}


def normalize_authors_str(raw: str, title: str = "") -> str:
    """Очищает строку авторов от шума: должностей, учреждений, кодов.
    На входе: "K Кабилова, доцент юридического факультета ТГУ"
    На выходе: "K Кабилова"

    title: если передан заголовок статьи — дополнительно отбрасываем
    персон-фрагменты, являющиеся дословным куском заголовка (частый артефакт
    PDF-парсинга локальных CiteX-источников: заголовок нарезается запятыми и
    вклеивается в author, напр. "PAGE NO. -, Behavioral Determinants, of Type
    II Diabetes, Outcomes: A Health Data, Analytics Approach" — все эти куски
    дословно встречаются в самом title).
    """
    if not raw or not raw.strip():
        return ""
    s = raw.strip()
    # Заглушки «автор отсутствует» из парсеров (uz/ru/en) → считаем автора пустым,
    # чтобы цитата начиналась с заголовка, а не с "Muallifi yo'q".
    if re.sub(r"[\s.\-,'’‘`ʻʼ]+", " ", s).strip().lower() in {
        "muallifi yo q", "muallifi yoq", "muallif yo q", "mualliflar yo q",
        "автор не указан", "авторы не указаны", "автор отсутствует", "без автора",
        "no author", "unknown", "n a", "н д", "б а", "anonymous", "аноним",
    }:
        return ""
    # Удаляем шум
    s = _AUTHOR_NOISE_RE.sub("", s)
    # Сжимаем пробелы и пунктуацию
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s*,\s*,+", ",", s)
    s = re.sub(r"\s*;\s*;+", ";", s)
    s = s.strip(" ,;-")
    # Разбиваем на персоны и фильтруем мусорные токены
    parts = [p.strip() for p in re.split(r"\s*(?:,|;|\sand\s|\sи\s|&)\s*", s)
             if p.strip()]
    title_norm = re.sub(r"\s+", " ", (title or "")).strip().lower()
    cleaned = []
    for p in parts:
        if p.lower() in _AUTHOR_DROP_TOKENS:
            continue
        # Слишком короткие огрызки (1-2 буквы без точки) — пропускаем,
        # но "K Кабилова" (инициал + фамилия) оставляем
        if len(p) < 2:
            continue
        # Кусок заголовка, дословно вклеенный в author (см. docstring) —
        # реальные ФИО не встречаются дословной фразой внутри title статьи.
        p_norm = re.sub(r"\s+", " ", p).strip().lower()
        if (title_norm and len(p_norm) >= 6 and " " in p_norm
                and p_norm in title_norm):
            continue
        if len(p.split()) > 6:
            # Скорее всего хвост названия статьи — режем
            p = " ".join(p.split()[:6])
        cleaned.append(p)
    return ", ".join(cleaned[:20])


# ── jurisdiction detection (для гео-квот) ───────────────────────────────────
_JURISDICTION_MARKERS = {
    "cis":   ["россия", "russia", "узбекистан", "uzbekistan", "казахстан",
              "kazakhstan", "беларусь", "belarus", "ukraine", "украина",
              "кыргыз", "tajik", "таджик", "moldova", "молдов", "сод",
              "sng", "cis"],
    "eu":    ["european union", "ес ", "евросоюз", "germany", "deutsch",
              "france", "frança", "italy", "italia", "spain", "españa",
              "poland", "polska", "netherlands", "sweden", "norway",
              "denmark", "finland", "belgium", "austria", "österreich",
              "european court", "espch", "еспч"],
    "uk":    ["united kingdom", "великобритани", "british", "england", "english law",
              "uk law", "london", "scotland"],
    "us":    ["united states", "u.s.", "american", "usa", "сша", "штаты",
              "california", "new york state", "federal rules"],
    "cn":    ["china", "chinese", "китай"],
    "tr":    ["turkey", "türkiye", "турция"],
    "jp":    ["japan", "japanese", "япония"],
    "intl":  ["international", "convention", "treaty", "un ", "iccpr",
              "ohchr", "council of europe", "cybercrime convention",
              "budapest convention"],
}


def detect_jurisdiction(s: dict) -> str:
    """Определяет правовую юрисдикцию источника по тексту/заголовку/журналу."""
    text = " ".join([
        (s.get("title") or ""),
        (s.get("journal") or ""),
        (s.get("text") or "")[:400],
    ]).lower()
    best, best_count = "world", 0
    for jur, markers in _JURISDICTION_MARKERS.items():
        c = sum(1 for m in markers if m in text)
        if c > best_count:
            best, best_count = jur, c
    return best


# ── source status ───────────────────────────────────────────────────────────
SOURCE_STATUS = {
    "ready":           "Готов к использованию",
    "needs_review":    "Требует проверки метаданных",
    "weak_relevance":  "Слабая релевантность",
    "incomplete":      "Неполный источник",
}


def assign_source_status(s: dict) -> str:
    """Присваивает статус: ready / needs_review / weak_relevance / incomplete."""
    score = float(s.get("score", 0) or 0)
    has_authors = bool((s.get("authors") or "").strip())
    has_year    = bool(s.get("year"))
    has_title   = bool((s.get("title") or "").strip())
    has_doi     = bool((s.get("doi") or "").strip())
    has_url     = bool((s.get("url") or "").strip())
    src_type    = s.get("source_type", "article")

    # Critical metadata absence
    if not has_title or (not has_authors and src_type != "legal_judgment"):
        return "incomplete"
    if not has_year:
        return "needs_review"
    if 0 < score < 0.78:
        return "weak_relevance"
    if not (has_doi or has_url) and src_type in ("article", "scholarly"):
        return "needs_review"
    return "ready"


# ── alphabetical sort (APA-compliant) ───────────────────────────────────────
def _surname_key(s: dict) -> str:
    """Ключ сортировки: фамилия первого автора в lowercase."""
    a = (s.get("authors") or "").strip()
    if not a:
        return "zzzz"   # пустые в конец
    first = re.split(r"[,;&]| and ", a)[0].strip()
    # "Иванов И. А." → "иванов"; "K Кабилова" → "кабилова"
    tokens = first.split()
    if not tokens:
        return "zzzz"
    # Самый длинный токен = фамилия (избегаем инициалов)
    longest = max(tokens, key=lambda t: len(t.strip(".")))
    return longest.lower().strip(".,;")


def sort_alphabetical(sources: list[dict]) -> list[dict]:
    return sorted(sources, key=_surname_key)


# ── quality stats ───────────────────────────────────────────────────────────
def compute_quality_stats(sources: list[dict], requested: int,
                           period: str) -> dict:
    """Подсчитывает квалити-метрики для preview-блока."""
    total = len(sources)
    with_year    = sum(1 for s in sources if s.get("year"))
    with_authors = sum(1 for s in sources if (s.get("authors") or "").strip())
    with_doi     = sum(1 for s in sources if (s.get("doi") or "").strip())
    with_url     = sum(1 for s in sources if (s.get("url") or "").strip())
    high = sum(1 for s in sources if s.get("relevance") == "high")
    med  = sum(1 for s in sources if s.get("relevance") == "medium")
    aux  = sum(1 for s in sources if s.get("relevance") == "aux")
    statuses = defaultdict(int)
    for s in sources:
        statuses[s.get("status", "ready")] += 1

    # readiness label
    ready = statuses["ready"]
    if total == 0:
        readiness = "empty"
    elif ready / total >= 0.7 and total >= max(requested - 10, 1):
        readiness = "high"
    elif ready / total >= 0.4:
        readiness = "medium"
    else:
        readiness = "low"

    return {
        "requested": requested,
        "found": total,
        "completion_ratio": round(total / max(requested, 1), 2),
        "with_year": with_year,
        "without_year": total - with_year,
        "with_authors": with_authors,
        "without_authors": total - with_authors,
        "with_doi": with_doi,
        "with_url": with_url,
        "by_relevance": {"high": high, "medium": med, "low": aux},
        "by_status": dict(statuses),
        "readiness": readiness,
        "period_applied": period,
    }


# ── geo balancing (when geo_focus="world") ──────────────────────────────────
def balance_by_jurisdiction(sources: list[dict], target: int,
                             min_per_bucket: int = 5) -> list[dict]:
    """При geo_focus=world — гарантирует мин. количество в каждом крупном бакете
    (cis/eu/us/uk/intl) если такие источники есть в pool. Остальные слоты идут
    по топ-score.
    """
    if target <= min_per_bucket * 4:
        return sources[:target]
    buckets = defaultdict(list)
    for s in sources:
        buckets[s.get("_jurisdiction") or detect_jurisdiction(s)].append(s)
    out, taken = [], set()
    # Pass 1: квота на каждый бакет
    for jur in ("cis", "eu", "us", "uk", "intl", "cn", "tr", "jp", "world"):
        for s in buckets.get(jur, [])[:min_per_bucket]:
            sid = id(s)
            if sid not in taken:
                out.append(s); taken.add(sid)
    # Pass 2: добиваем по score
    for s in sources:
        if len(out) >= target:
            break
        if id(s) not in taken:
            out.append(s); taken.add(id(s))
    return out[:target]


# ── APA 7 formatter ──────────────────────────────────────────────────────────
# Артефакты PDF-экстракции: индексные коды (УДК/UDK/UO'K/ББК/МРНТИ/ГРНТИ/DOI),
# вклеенные в поля author/title узбекских scholarly-источников. Пример из корпуса:
# "Sultanov Elimbet KalimbetovichНомер УДК:631.1(575.172)". Чистим на лету —
# мгновенно правит цитаты всех стилей без перезаписи 14M точек в Qdrant.
_INDEX_CODE_RE = re.compile(
    r"\s*(?:номер\s*)?(?:удк|udk|uo['`’]?k|ббк|bbk|мрнти|mrnti|грнти|grnti|doi)"
    r"\s*[:№\-]?\s*\d[\d.,:;()+/\-–\s]*",
    re.IGNORECASE,
)


def strip_index_codes(text: str) -> str:
    """Убирает вклеенные УДК/ББК/МРНТИ/DOI-коды из строки (author/title)."""
    if not text:
        return text
    t = _INDEX_CODE_RE.sub(" ", text)
    t = re.sub(r"\s{2,}", " ", t)
    return t.strip(" ,;:.–-")


# ── Post-processing хелперы: нормализация заголовков и авторов ───────────────
_INIT_RE = re.compile(r"^(?:[A-ZА-ЯЁ]|[A-ZА-ЯЁ]\.(?:[A-ZА-ЯЁ]\.?){0,3})$")
_PAT_CONT = ("дочь", "сын", "угли", "ўғли", "o'g'li", "o`g`li", "ogli", "ugli",
             "кизи", "qizi", "кызы", "оглы", "оғли")


def normalize_title(t: str) -> str:
    """ALL-CAPS заголовок → sentence case (латинские акронимы ML/AI/DNA сохраняем).
    Нормальный смешанный регистр не трогаем (порог 80% заглавных)."""
    t = re.sub(r"\s+", " ", (t or "")).strip()
    if not t:
        return t
    letters = [c for c in t if c.isalpha()]
    if not letters or sum(1 for c in letters if c.isupper()) / len(letters) < 0.8:
        return t

    def fix(w):
        core = re.sub(r"[^A-Za-zА-Яа-яЁё]", "", w)
        if not core:
            return w
        if re.fullmatch(r"[A-Z]{2,5}", core):   # латинский акроним
            return w
        return w.lower()

    base = " ".join(fix(w) for w in t.split())
    out, cap = [], True
    for ch in base:
        if cap and ch.isalpha():
            out.append(ch.upper()); cap = False
        else:
            out.append(ch)
            if ch in ".!?:":
                cap = True
    return "".join(out)


def _norm_initials(s: str) -> str:
    return " ".join(l + "." for l in re.findall(r"[A-ZА-ЯЁ]", s or ""))


def _is_initials(frag: str) -> bool:
    """Инициалы (возможно с пробелами): Т. С, И.О., А. А., B. C., А."""
    frag = (frag or "").strip()
    if not frag:
        return False
    toks = frag.replace(".", ". ").split()
    return bool(toks) and all(re.fullmatch(r"[A-ZА-ЯЁ]\.?", t) for t in toks)


def _fix_caps_name(name: str) -> str:
    """КАПС-имя «ДЕНИСОВА ДАРИНА ВАСИЛЬЕВНА» → Title Case. Дотированные инициалы (А.Ф.) не трогаем."""
    name = name.strip()
    letters = [c for c in name if c.isalpha()]
    if not letters or sum(1 for c in letters if c.isupper()) / len(letters) < 0.8:
        return name
    def fw(w):
        nodot = w.replace(".", "")
        if w.count(".") >= 1 and nodot.isalpha() and nodot.isupper() and len(nodot) <= 4:
            return w  # дотированные инициалы (А.Ф.) — оставить
        if len(nodot) <= 1:
            return w
        return w[0].upper() + w[1:].lower()
    return " ".join(fw(w) for w in name.split())


def _split_authors(raw: str) -> list:
    """Робастный сплит авторов. Мерджит узбекские отчества («дочь/кизи/угли»)
    и оторванные инициалы обратно к предыдущему имени (запятая внутри ФИО ≠ разделитель)."""
    raw = strip_index_codes(raw or "").strip()
    if not raw:
        return []
    rough = raw.split(";") if ";" in raw else raw.split(",")
    parts = []
    for frag in rough:
        frag = frag.strip()
        if not frag:
            continue
        low = frag.lower()
        cont = (frag[0].islower()
                or low.startswith(_PAT_CONT)
                or _is_initials(frag)
                or bool(_INIT_RE.match(frag)))
        # «Фамилия, Имя Отчество» (одно лицо): prev=голая одиночная фамилия, curr=2+ заглавных не-инициальных слова
        if not cont and parts:
            prev = parts[-1]
            prev_bare = ("," not in prev and len(prev.split()) == 1 and not _is_initials(prev))
            cw = frag.split()
            curr_gp = (len(cw) >= 2 and all(w[:1].isupper() and not _is_initials(w) for w in cw))
            if prev_bare and curr_gp:
                cont = True
        if cont and parts:
            parts[-1] = parts[-1].rstrip() + ", " + frag
        else:
            parts.append(frag)
    out = []
    for p in parts:
        p = re.sub(r"\s+", " ", p).strip(" ,;")
        if len(p) < 2:
            continue
        if p.lower() in _AUTHOR_DROP_TOKENS:
            continue
        out.append(_fix_caps_name(p))
    return out[:20]


def _name_inverted(name: str) -> str:
    """APA: «И.О. Фамилия» / «Фамилия И О» → «Фамилия, И. О.». Полные ФИО без
    инициалов и узбекские имена с отчеством оставляем как есть (не угадываем)."""
    name = re.sub(r"\s+", " ", (name or "").strip())
    if not name:
        return ""
    if "," in name:
        head, tail = name.split(",", 1)
        head, tail = head.strip(), tail.strip()
        if _is_initials(tail) or _INIT_RE.match(tail):
            return f"{head}, {_norm_initials(tail)}"
        tw = tail.split()
        if tw and len(tail) > 3 and all(w[:1].isupper() for w in tw):
            return f"{head}, {_norm_initials(tail)}"
        return f"{head}, {tail}"
    toks = name.split()
    # Русское/узб ФИО без инициалов: позиция фамилии — по отчеству
    _PATR = ("ович","евич","ьевич","инична","овна","евна","ична","кызы","қизи","угли","ўғли","оглы","оглу")
    if len(toks) == 3 and not any(_INIT_RE.match(t) for t in toks):
        low = [t.lower() for t in toks]
        if low[2].endswith(_PATR):       # Фамилия Имя Отчество
            return f"{toks[0]}, {_norm_initials(toks[1] + chr(32) + toks[2])}"
        if low[1].endswith(_PATR):       # Имя Отчество Фамилия
            return f"{toks[2]}, {_norm_initials(toks[0] + chr(32) + toks[1])}"
    if len(toks) >= 2:
        inits = [t for t in toks if _INIT_RE.match(t)]
        words = [t for t in toks if not _INIT_RE.match(t)]
        if inits and words:
            return f"{' '.join(words)}, {_norm_initials(' '.join(inits))}"
    return name


def _name_gost(name: str) -> str:
    """ГОСТ: «Фамилия И. О.» (без запятой)."""
    name = re.sub(r"\s+", " ", (name or "").strip())
    if not name:
        return ""
    if "," in name:
        head, tail = name.split(",", 1)
        head, tail = head.strip(), tail.strip()
        if _is_initials(tail) or _INIT_RE.match(tail):
            return f"{head} {_norm_initials(tail)}"
        tw = tail.split()
        if tw and len(tail) > 3 and all(w[:1].isupper() for w in tw):
            return f"{head} {_norm_initials(tail)}"
        return name
    toks = name.split()
    _PATR = ("ович","евич","ьевич","инична","овна","евна","ична","кызы","қизи","угли","ўғли","оглы","оглу")
    if len(toks) == 3 and not any(_INIT_RE.match(t) for t in toks):
        low = [t.lower() for t in toks]
        if low[2].endswith(_PATR):
            return f"{toks[0]} {_norm_initials(toks[1] + chr(32) + toks[2])}"
        if low[1].endswith(_PATR):
            return f"{toks[2]} {_norm_initials(toks[0] + chr(32) + toks[1])}"
    inits = [t for t in toks if _INIT_RE.match(t)]
    words = [t for t in toks if not _INIT_RE.match(t)]
    if inits and words:
        return f"{' '.join(words)} {_norm_initials(' '.join(inits))}"
    return name


def _apa_authors(authors_str: str) -> str:
    """APA 7: «Фамилия, И. О.», объединение через &, et al. (…) при 21+ авторах."""
    names = [_name_inverted(n) for n in _split_authors(authors_str)]
    if not names:
        return ""
    if len(names) == 1:
        return names[0]
    if len(names) == 2:
        return f"{names[0]}, & {names[1]}"
    if len(names) >= 21:
        return ", ".join(names[:19]) + ", … " + names[-1]
    return ", ".join(names[:-1]) + ", & " + names[-1]


def _mla_authors(authors_str: str) -> str:
    names = _split_authors(authors_str)
    if not names:
        return ""
    first = _name_inverted(names[0])
    if len(names) == 1:
        return first
    if len(names) == 2:
        return f"{first}, and {names[1]}"
    return f"{first}, et al."


def _chicago_authors(authors_str: str) -> str:
    names = _split_authors(authors_str)
    if not names:
        return ""
    first = _name_inverted(names[0])
    rest = [_name_gost(x) for x in names[1:]]
    if not rest:
        return first
    if len(rest) == 1:
        return f"{first}, and {rest[0]}"
    return f"{first}, " + ", ".join(rest[:-1]) + ", and " + rest[-1]


def _harvard_authors(authors_str: str) -> str:
    names = [_name_gost(n) for n in _split_authors(authors_str)]
    if not names:
        return ""
    if len(names) == 1:
        return names[0]
    return ", ".join(names[:-1]) + " and " + names[-1]


def _vancouver_authors(authors_str: str) -> str:
    out = []
    for n in _split_authors(authors_str):
        g = _name_gost(n)
        m = re.match(r"^(.*?)\s((?:[A-ZА-ЯЁ]\.\s?)+)$", g)
        if m:
            inits = re.findall(r"[A-ZА-ЯЁ]", m.group(2))
            out.append(f"{m.group(1).strip()} {''.join(inits)}")
        else:
            out.append(g)
    if len(out) > 6:
        return ", ".join(out[:6]) + ", et al."
    return ", ".join(out)


def format_apa7(s: dict) -> str:
    """APA 7 citation."""
    st = s.get("source_type", "article")

    # Судебные решения — APA Legal style
    if st == "legal_judgment":
        case = s.get("case_number") or "?"
        title = s.get("title", "").strip() or "Судебное решение"
        # Постановление/Приговор (Дело №X). (Год). Источник.
        year = s.get("year") or ""
        return (f"{title} (Дело №{case}). "
                f"{('('+str(year)+'). ') if year else '(n.d.). '}"
                f"sud.sandi.uz.").strip()

    if st == "patent":
        title = s.get("title", "")
        year = s.get("year")
        patent_no = s.get("patent_number", "")
        parts = []
        if s.get("authors"): parts.append(s["authors"])
        parts.append(f"({year})." if year else "(n.d.).")
        if title: parts.append(f"{title}")
        if patent_no: parts.append(f"(Patent No. {patent_no}).")
        return " ".join(parts).strip()

    # Стандартная статья / scholarly
    authors = _apa_authors(s.get("authors", "") or "")
    year = s.get("year")
    title = (s.get("title") or "").strip().rstrip(".")
    journal = (s.get("journal") or "").strip()
    volume = s.get("volume") or ""
    issue = s.get("issue") or ""
    pages = s.get("pages") or ""
    doi = (s.get("doi") or "").strip()
    url = (s.get("url") or "").strip()

    parts = []
    if authors:
        parts.append(f"{authors}")
    # APA 7: при отсутствии года ОБЯЗАТЕЛЬНО (n.d.) — "no date"
    parts.append(f"({year})." if year else "(n.d.).")
    if title:
        parts.append(f"{title}.")
    if journal:
        j = journal
        if volume:
            j += f", {volume}"
        if issue:
            j += f"({issue})"
        if pages:
            j += f", {pages}"
        parts.append(f"*{j}*.")
    if doi:
        parts.append(f"https://doi.org/{doi.replace('https://doi.org/', '')}")
    elif url:
        parts.append(url)
    return " ".join(parts).strip()


# ── ГОСТ Р 7.0.5-2008 ────────────────────────────────────────────────────────
def format_gost(s: dict) -> str:
    """ГОСТ Р 7.0.5-2008 — стиль для российских/узбекских научных работ."""
    authors = ", ".join(_name_gost(n) for n in _split_authors(s.get("authors") or ""))
    title = (s.get("title") or "").strip().rstrip(".")
    year = s.get("year") or ""
    journal = (s.get("journal") or "").strip()
    volume = s.get("volume") or ""
    issue = s.get("issue") or ""
    pages = s.get("pages") or ""
    doi = (s.get("doi") or "").strip()
    parts = []
    if authors:
        parts.append(f"{authors}")
    if title:
        parts.append(f"{title} //" if journal else f"{title}.")
    if journal:
        j = journal
        if year: j += f". {year}."
        if volume: j += f" Т. {volume}."
        if issue: j += f" № {issue}."
        if pages: j += f" С. {pages}."
        parts.append(j)
    elif year:
        parts.append(f"{year}.")
    if doi:
        parts.append(f"DOI: {doi}")
    return " ".join(parts).strip()


# ── MLA 9 ────────────────────────────────────────────────────────────────────
def format_mla(s: dict) -> str:
    authors = _mla_authors(s.get("authors") or "")
    title = (s.get("title") or "").strip().rstrip(".")
    journal = (s.get("journal") or "").strip()
    year = s.get("year") or ""
    volume = s.get("volume") or ""
    issue = s.get("issue") or ""
    pages = s.get("pages") or ""
    parts = []
    if authors: parts.append(authors if authors.endswith(".") else authors + ".")
    if title: parts.append(f'"{title}."')
    if journal:
        j = f"*{journal}*"
        if volume: j += f", vol. {volume}"
        if issue: j += f", no. {issue}"
        if year: j += f", {year}"
        if pages: j += f", pp. {pages}"
        parts.append(j + ".")
    return " ".join(parts).strip()


# ── Chicago ─────────────────────────────────────────────────────────────────
def format_chicago(s: dict) -> str:
    authors = _chicago_authors(s.get("authors") or "")
    title = (s.get("title") or "").strip().rstrip(".")
    journal = (s.get("journal") or "").strip()
    year = s.get("year") or ""
    volume = s.get("volume") or ""
    issue = s.get("issue") or ""
    pages = s.get("pages") or ""
    parts = []
    if authors: parts.append(authors if authors.endswith(".") else authors + ".")
    if year: parts.append(f"{year}.")
    if title: parts.append(f'"{title}."')
    if journal:
        j = f"*{journal}*"
        if volume: j += f" {volume}"
        if issue: j += f", no. {issue}"
        if pages: j += f": {pages}"
        parts.append(j + ".")
    return " ".join(parts).strip()


# ── Harvard ─────────────────────────────────────────────────────────────────
def format_harvard(s: dict) -> str:
    authors = _harvard_authors(s.get("authors") or "")
    title = (s.get("title") or "").strip().rstrip(".")
    journal = (s.get("journal") or "").strip()
    year = s.get("year") or ""
    volume = s.get("volume") or ""
    issue = s.get("issue") or ""
    pages = s.get("pages") or ""
    parts = []
    if authors: parts.append(f"{authors}")
    if year: parts.append(f"({year}).")
    if title: parts.append(f"'{title}',")
    if journal:
        j = f"*{journal}*"
        if volume: j += f", {volume}"
        if issue: j += f"({issue})"
        if pages: j += f", pp. {pages}"
        parts.append(j + ".")
    return " ".join(parts).strip()


# ── Vancouver ──────────────────────────────────────────────────────────────
def format_vancouver(s: dict) -> str:
    authors = _vancouver_authors(s.get("authors") or "")
    title = (s.get("title") or "").strip().rstrip(".")
    journal = (s.get("journal") or "").strip()
    year = s.get("year") or ""
    volume = s.get("volume") or ""
    issue = s.get("issue") or ""
    pages = s.get("pages") or ""
    parts = []
    if authors: parts.append(authors if authors.endswith(".") else authors + ".")
    if title: parts.append(f"{title}.")
    if journal:
        j = journal
        if year: j += f". {year}"
        if volume: j += f";{volume}"
        if issue: j += f"({issue})"
        if pages: j += f":{pages}"
        parts.append(j + ".")
    return " ".join(parts).strip()


# ── RIS export (EndNote/Zotero/Mendeley) ───────────────────────────────────
def format_ris(s: dict) -> str:
    st = s.get("source_type", "article")
    ris_type = {
        "article": "JOUR", "scholarly": "JOUR",
        "legal_judgment": "STAT", "legal_normative": "STAT",
        "patent": "PAT", "book": "BOOK",
    }.get(st, "JOUR")
    lines = [f"TY  - {ris_type}"]
    for a in _split_authors(s.get("authors") or ""):
        lines.append(f"AU  - {_name_inverted(a)}")
    if s.get("title"):   lines.append(f"TI  - {s['title']}")
    if s.get("journal"): lines.append(f"JO  - {s['journal']}")
    if s.get("year"):    lines.append(f"PY  - {s['year']}")
    if s.get("volume"):  lines.append(f"VL  - {s['volume']}")
    if s.get("issue"):   lines.append(f"IS  - {s['issue']}")
    if s.get("pages"):
        pages = str(s["pages"])
        if "-" in pages:
            sp, ep = pages.split("-", 1)
            lines.append(f"SP  - {sp.strip()}")
            lines.append(f"EP  - {ep.strip()}")
        else:
            lines.append(f"SP  - {pages}")
    if s.get("doi"):     lines.append(f"DO  - {s['doi']}")
    if s.get("url"):     lines.append(f"UR  - {s['url']}")
    if s.get("language"):lines.append(f"LA  - {s['language']}")
    lines.append("ER  - ")
    return "\n".join(lines)


# ── Citation router ──────────────────────────────────────────────────────────
CITATION_FORMATTERS = {
    "apa7":      format_apa7,
    "apa":       format_apa7,  # alias
    "gost":      format_gost,
    "mla":       format_mla,
    "chicago":   format_chicago,
    "harvard":   format_harvard,
    "vancouver": format_vancouver,
}


def format_citation(s: dict, style: str = "apa7") -> str:
    fn = CITATION_FORMATTERS.get((style or "apa7").lower(), format_apa7)
    return fn(s)


# ── BibTeX formatter ─────────────────────────────────────────────────────────
def _bibtex_key(s: dict) -> str:
    """Стабильный bibtex-ключ: <первый автор><год><первое слово title>."""
    aid = s.get("article_id", "")
    if isinstance(aid, str) and aid.startswith("case_"):
        return f"sud{aid[5:]}"
    authors = s.get("authors", "") or "anon"
    first_author = re.split(r"[,\s]", authors.strip(), maxsplit=1)[0].lower()
    first_author = re.sub(r"\W+", "", first_author) or "anon"
    year = str(s.get("year") or "nd")
    first_word = (s.get("title") or "").lower().split()[:1]
    fw = re.sub(r"\W+", "", first_word[0]) if first_word else "x"
    return f"{first_author}{year}{fw}"[:30]


def format_bibtex(s: dict) -> str:
    st = s.get("source_type", "article")
    bib_type = {
        "article": "article", "scholarly": "article",
        "legal_judgment": "misc", "legal_normative": "misc",
        "patent": "patent", "book": "book",
    }.get(st, "article")

    key = _bibtex_key(s)
    fields = []
    _bib_auth = " and ".join(_name_inverted(n) for n in _split_authors(s.get("authors") or ""))
    if _bib_auth: fields.append(f'  author = {{{_bib_auth}}}')
    if s.get("title"):   fields.append(f'  title = {{{s["title"]}}}')
    if s.get("year"):    fields.append(f'  year = {{{s["year"]}}}')
    if s.get("journal"): fields.append(f'  journal = {{{s["journal"]}}}')
    if s.get("volume"):  fields.append(f'  volume = {{{s["volume"]}}}')
    if s.get("issue"):   fields.append(f'  number = {{{s["issue"]}}}')
    if s.get("pages"):   fields.append(f'  pages = {{{s["pages"]}}}')
    if s.get("doi"):     fields.append(f'  doi = {{{s["doi"]}}}')
    if s.get("url"):     fields.append(f'  url = {{{s["url"]}}}')
    if st == "legal_judgment" and s.get("case_number"):
        fields.append(f'  note = {{Судебное дело №{s["case_number"]}, sud.sandi.uz}}')
    return f"@{bib_type}{{{key},\n" + ",\n".join(fields) + "\n}"


# ── annotation (минимальная) ─────────────────────────────────────────────────
def make_annotation(s: dict) -> str:
    """1-2 предложения о пользе источника.

    Приоритет:
      1) `abstract` из MySQL (после enrich) — настоящая аннотация автора.
      2) Первое содержательное предложение из chunk-текста (fallback).
    """
    abstract = (s.get("abstract") or "").strip()
    if abstract:
        # Trim very long abstracts; show 1-3 sentences
        sentences = re.split(r'(?<=[.!?])\s+', abstract)
        chunk, total = [], 0
        for sent in sentences:
            chunk.append(sent.strip())
            total += len(sent)
            if total > 350 or len(chunk) >= 3:
                break
        return " ".join(chunk).strip()

    text = (s.get("text") or "").strip()
    if not text:
        return ""
    # Первое предложение длиной 50-300 символов
    sentences = re.split(r'(?<=[.!?])\s+', text)
    for sent in sentences:
        if 50 <= len(sent) <= 300:
            return sent.strip()
    return (text[:200] + "...") if len(text) > 200 else text


# ── relevance label ──────────────────────────────────────────────────────────
def relevance_label(score: float) -> str:
    if score >= 0.92:
        return "high"
    if score >= 0.85:
        return "medium"
    return "aux"


# ── warnings ─────────────────────────────────────────────────────────────────
WARNING_MESSAGES = {
    "no_doi": "Источник не имеет DOI",
    "out_of_period_but_foundational": "Источник старше выбранного периода, но включён как фундаментальный",
    "no_authors": "Авторы не указаны — метаданные требуют ручной проверки",
    "adjacent_topic": "Источник относится к смежной теме",
    "low_relevance": "Релевантность ниже среднего — проверьте применимость",
    "metadata_incomplete": "Метаданные требуют ручной проверки",
}


def make_warnings(s: dict, period_year_cutoff: int | None = None) -> list[dict]:
    """Каждое предупреждение — dict с code+message для UI."""
    w = []
    year = s.get("year")
    if not s.get("doi") and s.get("source_type") in ("article", "scholarly"):
        w.append({"code": "no_doi", "message": WARNING_MESSAGES["no_doi"]})
    if period_year_cutoff and year and year < period_year_cutoff:
        w.append({"code": "out_of_period_but_foundational",
                  "message": WARNING_MESSAGES["out_of_period_but_foundational"]})
    if not s.get("authors") and s.get("source_type") != "legal_judgment":
        w.append({"code": "no_authors", "message": WARNING_MESSAGES["no_authors"]})
    sc = s.get("score", 0) or 0
    if 0 < sc < 0.78:
        w.append({"code": "low_relevance", "message": WARNING_MESSAGES["low_relevance"]})
    return w


# ── Thematic blocks (постфактум кластеризация по содержимому) ───────────────
# Маркеры на русском/английском — простая эвристика, в Pro-режиме можно через LLM
THEMATIC_BLOCKS = {
    "Теоретические основы": [
        "теори", "концепци", "подход", "парадигм", "framework", "theoretical",
        "theory", "concept", "philosophical", "model"
    ],
    "Методология": [
        "метод", "методолог", "алгоритм", "процедур", "method", "methodology",
        "approach", "procedure", "technique"
    ],
    "Эмпирические исследования": [
        "эмпирич", "эксперимент", "результат", "выборк", "анализ данных",
        "empirical", "experiment", "results", "sample", "dataset", "evaluation"
    ],
    "Технологии и инструменты": [
        "технолог", "инструмент", "система", "платформ", "софт", "программ",
        "technology", "tool", "system", "platform", "software", "implementation"
    ],
    "Зарубежный опыт": [
        "europe", "usa", "germany", "france", "uk", "japan", "korea", "international",
        "comparative", "cross-country"
    ],
    "Источники по Узбекистану / ЦА": [
        "узбекистан", "tashkent", "samarkand", "centra asia", "uzbek",
        "kazakhstan", "kyrgyz"
    ],
    "Правовое регулирование": [
        "законодательств", "норма", "правов", "регулирован", "статья", "ук", "гк",
        "law", "regulation", "legal", "statute", "code"
    ],
    "Обзорные работы": [
        "обзор", "систематич", "литератур", "review", "survey", "meta-analysis",
        "systematic"
    ],
}


def classify_thematic_block(s: dict) -> str:
    """Определяет тематический блок источника по тексту + заголовку."""
    text = " ".join([
        (s.get("title") or ""),
        (s.get("text") or "")[:500],
        (s.get("annotation") or ""),
    ]).lower()
    if not text.strip():
        return "Прочее"
    best_block, best_score = "Прочее", 0
    for block, markers in THEMATIC_BLOCKS.items():
        score = sum(1 for m in markers if m in text)
        if score > best_score:
            best_score = score
            best_block = block
    return best_block if best_score > 0 else "Прочее"


# ── verify_real (anti-hallucination guard) ───────────────────────────────────
def verify_real_source(s: dict) -> dict:
    """Возвращает {is_verified: bool, verification_data: {...}}.

    Источник считается верифицированным если есть DOI / ISBN / случай суда / article_id.
    Используется для пометки 'real source' vs 'metadata-only'.
    """
    has_doi = bool((s.get("doi") or "").strip())
    has_isbn = bool((s.get("isbn") or "").strip())
    has_url = bool((s.get("url") or "").strip())
    has_aid = s.get("article_id") is not None
    has_case = bool((s.get("case_number") or "").strip())
    verified = has_doi or has_isbn or has_aid or has_case
    return {
        "is_verified": verified,
        "verification_data": {
            "doi": s.get("doi") or None,
            "isbn": s.get("isbn") or None,
            "url": s.get("url") or None,
            "article_id": s.get("article_id") or None,
            "case_number": s.get("case_number") or None,
        },
    }


# ── main pipeline ────────────────────────────────────────────────────────────
def _bibliography_docx_b64(enriched: list[dict], citation_style: str, topic: str = "") -> str:
    """Собирает .docx со списком литературы в ВЫБРАННОМ стиле → base64.
    Возвращает '' если python-docx недоступен (graceful)."""
    try:
        import base64
        from io import BytesIO
        from docx import Document
    except Exception as e:
        print(f"[bibliography] docx unavailable: {e}")
        return ""
    style_key = (citation_style or "apa7").lower()
    doc = Document()
    doc.add_heading("Список литературы", level=1)
    if topic:
        p = doc.add_paragraph()
        p.add_run(f"Тема: {topic}").italic = True
    for s in enriched:
        cit = (s.get("citation_alternatives", {}).get(style_key)
               or s.get("citation")
               or s.get("citation_alternatives", {}).get("apa7", ""))
        doc.add_paragraph(cit, style="List Number")
    buf = BytesIO()
    doc.save(buf)
    return base64.b64encode(buf.getvalue()).decode("ascii")


def build_bibliography(
    topic: str,
    aspects: list[str] | None,
    keywords: list[str] | None,
    research_question: str | None,
    period: str = "all",
    languages: list[str] | None = None,
    source_types: list[str] | None = None,
    count: int = 30,
    citation_style: str = "apa7",
    domain: str | None = None,
    geo_focus: str | None = None,
    work_type: str | None = None,
    include_patents: bool = False,
    search_func=None,
    embed_func=None,
    enrich_func=None,
    filter_uz: bool = False,
) -> dict:
    """Главный pipeline сборки библиографии.

    Args:
        topic: основная тема (обязательно)
        aspects: список аспектов (3-7 направлений)
        keywords: ключевые слова
        research_question: исследовательский вопрос
        period: 5y/10y/20y/all/mixed-70-30
        languages: ru, en, uz, tr, de, fr, zh
        source_types: article, scholarly, legal_judgment, legal_normative, patent, book
        count: количество источников
        citation_style: apa7/gost/mla/chicago/harvard/vancouver
        domain: область знания (право, экономика, медицина, …) — используется в decompose
        geo_focus: world/uz/ca/ru/eu/us/tr/cn — добавляется к sub-queries
        work_type: referat/kursovaya/article/diploma/master/phd (информационно)
        include_patents: при True boost'им source_type=patent
        search_func: функция (vector, top_k) → list[dict] (vector_store.search)
        embed_func: функция (text) → vector (embedder.embed_query)

    Returns:
        Структурированный результат: sources[], by_cluster, by_thematic_block,
        citation_style, exports (bibtex_full, ris_full, apa_plain), warnings_summary.
    """
    if not search_func or not embed_func:
        raise ValueError("search_func and embed_func required")

    queries = decompose_query(
        topic, aspects or [], keywords or [], research_question,
        domain=domain, geo_focus=geo_focus,
    )

    # Pool: для каждого sub-query берём top-K, сливаем.
    # Boost per_query_top — после dedup/filter теряется до 50-70%, нужен запас.
    raw_pool = []
    per_query_top = max(40, (count * 4) // max(len(queries), 1))

    # Параллельный поиск по sub-queries (embed+search I/O-bound) — раньше был
    # последовательный цикл, ~6-12 запросов × несколько сек = главный тормоз (~58с).
    # Тот же ThreadPool-паттерн, что и в enrich_via_crossref. Итерации независимы.
    def _search_one(q):
        try:
            vec = embed_func(q)
            # per_collection=True: храним top_k из КАЖДОЙ коллекции отдельно,
            # чтобы scholarly/legal не вытеснялись inlibrary_articles
            try:
                results = search_func(vec, top_k=per_query_top, per_collection=True)
            except TypeError:
                # legacy search_func без per_collection param
                results = search_func(vec, top_k=per_query_top)
            for r in results:
                r["_from_query"] = q
            return results
        except Exception as e:
            print(f"[bibliography] subquery err: {e}")
            return []

    if queries:
        with ThreadPoolExecutor(max_workers=min(len(queries), 3)) as _ex:
            for _results in _ex.map(_search_one, queries):
                raw_pool.extend(_results)

    # Dedup
    pool = dedup(raw_pool)
    # Sort by score
    pool.sort(key=lambda r: r.get("score", 0), reverse=True)

    # Enrichment from MySQL (year, abstract, doi, volume, pages, authors, journal_id)
    if enrich_func is not None:
        try:
            aids = [s["article_id"] for s in pool
                    if isinstance(s.get("article_id"), int)]
            meta = enrich_func(aids)
            pool = enrich_with_meta(pool, meta)
        except Exception as e:
            print(f"[bibliography] enrich err: {e}")

    # ★ Crossref enrichment для top-N источников без DOI (опционально)
    if os.environ.get("BIB_CROSSREF_ENRICH", "on").lower() == "on":
        try:
            pool = enrich_via_crossref(pool, limit=min(count, 15))
        except Exception as e:
            print(f"[bibliography] crossref err: {e}")

    # Normalize authors (clean up positions/affiliations from PDF parser noise)
    # + заголовки ALL-CAPS → sentence case (применяется до всех форматтеров)
    # Title нормализуем первым — normalize_authors_str использует его, чтобы
    # отбросить куски заголовка, вклеенные в author.
    for s in pool:
        s["title"] = normalize_title(s.get("title") or "")
        s["authors"] = normalize_authors_str(s.get("authors") or "", s.get("title") or "")

    # Detect jurisdiction (for quotas + UI badges)
    for s in pool:
        s["_jurisdiction"] = detect_jurisdiction(s)

    # ── Track rejected with reasons ─────────────────────────────────────────
    rejected = []
    # Mask Ziyonet/UniLibrary brand from journal label (статьи остаются в выдаче,
    # но в библиографии — нейтральное «Учебное пособие / Диссертация / …»).
    # filter_uz=True (default) — drop полностью; filter_uz=False — mask, оставить.
    if filter_uz:
        kept = []
        for s in pool:
            if s.get("_is_uz") or _is_uz_by_journal_name(s):
                rejected.append({
                    "title": (s.get("title") or "")[:160],
                    "reason": "uz_source",
                    "score": round(float(s.get("score", 0) or 0), 3),
                })
            else:
                kept.append(s)
        pool = kept
    else:
        for s in pool:
            mask_uz_journal(s)

    # Period filter — но без года не выкидываем сразу, помечаем для отдельного блока
    no_year_bucket = []
    if period and period not in ("all", "", None):
        now = datetime.now().year
        cutoffs = {"5y": now - 5, "10y": now - 10, "20y": now - 20}
        if period in cutoffs:
            cutoff = cutoffs[period]
            kept = []
            for s in pool:
                yr = s.get("year")
                if not yr:
                    s["_needs_year_review"] = True
                    no_year_bucket.append(s)
                elif yr >= cutoff:
                    kept.append(s)
                else:
                    rejected.append({
                        "title": (s.get("title") or "")[:160],
                        "year": yr,
                        "reason": "out_of_period",
                        "score": round(float(s.get("score", 0) or 0), 3),
                    })
            pool = kept
        elif period.startswith("mixed-"):
            pool = filter_by_period(pool, period)

    if languages:
        before = len(pool)
        pool = filter_by_language(pool, languages)
        if before != len(pool):
            rejected.append({
                "reason": "language_filter",
                "count": before - len(pool),
            })

    if source_types:
        pool = filter_by_source_type(pool, source_types)

    # Patent boost (если требует, и есть patent-источники)
    if include_patents:
        patents = [s for s in pool if s.get("source_type") == "patent"]
        non_patents = [s for s in pool if s.get("source_type") != "patent"]
        # patents впереди, чтобы не были обрезаны cap'ом
        pool = patents + non_patents

    # Geo balancing: для geo_focus=world балансируем по правовым системам
    if (geo_focus or "world").lower() == "world" and len(pool) > count:
        pool = balance_by_jurisdiction(pool, count, min_per_bucket=max(3, count // 20))
    else:
        pool = pool[:count]

    # Enrich
    period_cutoff = None
    if period in {"5y", "10y", "20y"}:
        period_cutoff = datetime.now().year - {"5y": 5, "10y": 10, "20y": 20}[period]

    # Crossref biblio-обогащение по DOI (том/выпуск/страницы) для финальных источников
    if os.environ.get("BIB_CROSSREF_ENRICH", "on").lower() == "on":
        try:
            enrich_biblio_via_doi(pool, limit=len(pool))
        except Exception as e:
            print(f"[bibliography] doi-biblio err: {e}")

    enriched = []
    for r in pool:
        # Все 6 стилей цитирования (основной + bibtex + ris)
        citation = format_citation(r, citation_style)
        verification = verify_real_source(r)
        thematic = classify_thematic_block(r)
        status = assign_source_status(r)
        _doi = (r.get("doi") or "").replace("https://doi.org/", "").replace("http://doi.org/", "").strip()
        _oa = (r.get("oa_url") or "").strip()
        _doi_url = ("https://doi.org/" + _doi) if _doi else ""
        _read = _oa or _doi_url or (r.get("source_url") or "") or (r.get("book_url") or "")

        item = {
            **{k: v for k, v in r.items() if not k.startswith("_") and k != "text"},
            "citation": citation,
            "citation_style": citation_style,
            "status": status,
            "status_label": SOURCE_STATUS.get(status, status),
            "jurisdiction": r.get("_jurisdiction") or "world",
            # Альтернативные форматы для UI (можно показать другой стиль без re-fetch)
            "citation_alternatives": {
                "apa7":      format_apa7(r),
                "gost":      format_gost(r),
                "mla":       format_mla(r),
                "chicago":   format_chicago(r),
                "harvard":   format_harvard(r),
                "vancouver": format_vancouver(r),
            },
            "bibtex": format_bibtex(r),
            "ris":    format_ris(r),
            "annotation": make_annotation(r),
            "relevance": relevance_label(r.get("score", 0)),
            "score":   round(float(r.get("score", 0) or 0), 4),
            "warnings": make_warnings(r, period_cutoff),
            "cluster": CLUSTER_NAMES.get(r.get("source_type", "article"),
                                          r.get("source_type")),
            "thematic_block": thematic,
            "verification": verification,
            "read_url": _read,        # единая «читать» ссылка (OA-PDF → DOI → источник)
            "pdf_url": _oa,            # прямой OA-PDF (если есть)
            "has_pdf": bool(_oa),
            "doi_url": _doi_url,
            "evidence_text": (r.get("text") or "")[:600],  # для UI «почему полезен»
            "from_query": r.get("_from_query", ""),
        }
        enriched.append(item)

    clustered = cluster(enriched)

    # Группировка по тематике (постфактум)
    by_thematic = defaultdict(list)
    for s in enriched:
        by_thematic[s["thematic_block"]].append(s)

    # Summary
    warnings_summary = defaultdict(int)
    for s in enriched:
        for w in s.get("warnings") or []:
            warnings_summary[w["code"]] += 1
    verified_count = sum(1 for s in enriched if s["verification"]["is_verified"])
    quality = compute_quality_stats(enriched, count, period)

    # Coverage warnings: top-level подсказки пользователю
    coverage_warnings = []
    if len(enriched) < count * 0.7:
        coverage_warnings.append({
            "code": "underfilled",
            "severity": "high",
            "message": (f"Найдено {len(enriched)} из запрошенных {count} источников. "
                        "Расширьте параметры (период, языки, типы) или ослабьте "
                        "филтр гео-фокуса."),
        })
    by_jur_count = defaultdict(int)
    for s in enriched:
        by_jur_count[s.get("jurisdiction", "world")] += 1
    if (geo_focus or "world") == "world" and by_jur_count.get("cis", 0) > len(enriched) * 0.7:
        coverage_warnings.append({
            "code": "geo_skew_cis",
            "severity": "medium",
            "message": "Перекос в сторону СНГ/русскоязычных источников. "
                       "Подумайте о добавлении англоязычных запросов.",
        })
    if quality["without_year"] > len(enriched) * 0.3:
        coverage_warnings.append({
            "code": "many_without_year",
            "severity": "medium",
            "message": (f"{quality['without_year']} источников без указания года. "
                        "Они вынесены в блок «требует проверки»."),
        })

    # Alphabetical APA (для блоков «список литературы»)
    sorted_apa = sort_alphabetical(enriched)

    # Bucket: источники без года (с фильтром периода)
    needs_year_review = [s for s in enriched if not s.get("year")]

    return {
        "topic": topic,
        "queries_used": queries,
        "total": len(enriched),
        "citation_style": citation_style,
        "request_params": {
            "work_type": work_type,
            "domain": domain,
            "geo_focus": geo_focus,
            "period": period,
            "languages": languages,
            "source_types": source_types,
            "include_patents": include_patents,
        },
        "sources": enriched,
        "by_cluster": {
            cluster_name: [{"index": i, "citation": s["citation"]}
                           for i, s in enumerate(enriched)
                           if s["cluster"] == cluster_name]
            for cluster_name in clustered.keys()
        },
        "by_thematic_block": {
            block: [{"index": i, "citation": s["citation"]}
                    for i, s in enumerate(enriched)
                    if s["thematic_block"] == block]
            for block in by_thematic.keys()
        },
        "stats": {
            "verified": verified_count,
            "metadata_only": len(enriched) - verified_count,
            "warnings_by_code": dict(warnings_summary),
        },
        "quality": quality,
        "coverage_warnings": coverage_warnings,
        "rejected_candidates": rejected[:50],
        "needs_year_review": [{"index": i, "title": s["title"], "authors": s.get("authors","")}
                              for i, s in enumerate(enriched) if not s.get("year")][:30],
        "by_jurisdiction": dict(by_jur_count),
        "sorted_apa": [{"index": enriched.index(s), "citation": s["citation_alternatives"]["apa7"]}
                       for s in sorted_apa],
        "exports": {
            "bibtex_full": "\n\n".join(s["bibtex"] for s in enriched),
            "ris_full":    "\n".join(s["ris"] for s in enriched),
            "apa_plain":   "\n\n".join(f"{i+1}. {s['citation_alternatives']['apa7']}"
                                       for i, s in enumerate(enriched)),
            "apa_sorted":  "\n\n".join(s["citation_alternatives"]["apa7"]
                                        for s in sorted_apa),
            # Экспорт в ВЫБРАННОМ стиле (gost/mla/chicago/harvard/vancouver), не только APA
            "formatted_full":   "\n\n".join(f"{i+1}. {s['citation']}"
                                            for i, s in enumerate(enriched)),
            "formatted_sorted": "\n\n".join(
                s["citation_alternatives"].get((citation_style or "apa7").lower(),
                                               s["citation_alternatives"]["apa7"])
                for s in sorted_apa),
            "style": (citation_style or "apa7").lower(),
            # Word .docx в выбранном стиле (base64)
            "docx_b64": _bibliography_docx_b64(enriched, citation_style, topic),
        },
        # Legacy fields (для обратной совместимости со старым frontend)
        "bibtex_full": "\n\n".join(s["bibtex"] for s in enriched),
    }
