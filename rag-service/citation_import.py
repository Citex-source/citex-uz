"""Citation Import — поиск доказательных цитат и парафразов для научного текста.

Принцип:
1. Текст пользователя разбивается на атомарные утверждения (claims).
2. Для каждого claim ищется evidence в Qdrant (multi-collection).
3. Для каждого evidence определяется тип отношения:
   - supports        — подтверждает
   - qualifies       — уточняет
   - limits          — ограничивает применимость
   - contradicts     — противоречит
   - disputes        — указывает на спорность
4. Direct quote выдаётся ТОЛЬКО если фрагмент дословно найден в evidence_text
   (verbatim substring match с нормализацией пробелов).
   Если не найден — выдаём parafrase с пометкой.

Anti-hallucination: НИКОГДА не генерируем direct_quote через LLM.
"""
from __future__ import annotations
import os
import re
import json
from collections import defaultdict

try:
    import httpx
except Exception:  # pragma: no cover
    httpx = None


# Порог релевантности evidence (e5-small cosine). Хорошие совпадения обычно 0.78+,
# шум < 0.70. Берём расширенный пул кандидатов и отсекаем слабое, чтобы в цитаты
# не попадали нерелевантные источники. Конфиг: env CITATION_MIN_RELEVANCE.
MIN_RELEVANCE = float(os.getenv("CITATION_MIN_RELEVANCE", "0.70"))

# Лексический гейт релевантности: dense-эмбеддинг e5-small имеет высокий шумовой
# пол (~0.85) — нерелевантные документы (напр. «уравнение Бесселя» к юр.тексту)
# получают тот же score, что и релевантные. Дополнительно требуем реального
# пересечения значимых слов между claim и evidence.
_OVERLAP_DROP = float(os.getenv("CITATION_OVERLAP_DROP", "0.08"))     # < этого — выкидываем как шум
_OVERLAP_SUPPORT = float(os.getenv("CITATION_OVERLAP_SUPPORT", "0.22"))  # >= для «Подтверждает»
_STOP_WORDS = set((
    "этот эта это эти того тому этом которые который которая которых должен должна должно "
    "должны быть была были было через при для что чтобы как так уже еще или либо если "
    "когда тогда также если этого процесса является важным аспектом например всю "
    "the and for that this with from have has are was were will not but which their "
    "ham va bilan uchun bu shu emas lekin ammo"
).split())

def _content_words(s: str) -> set:
    return {w for w in re.findall(r"[a-zа-яёўқғҳ0-9]{4,}", (s or "").lower())
            if w not in _STOP_WORDS}

def _overlap_ratio(claim: str, evidence: str) -> float:
    cw = _content_words(claim)
    if not cw:
        return 0.0
    return len(cw & _content_words(evidence)) / len(cw)


# ── claim extraction ────────────────────────────────────────────────────────
def split_claims(text: str) -> list[str]:
    """Простая декомпозиция текста на атомарные утверждения.

    В Pro-режиме можно подключить LLM (тогда вызывается из llm.py).
    Здесь — лексическая эвристика: разделение по точкам, точкам с запятой,
    разделителям ", а также ", ", но ", ", при этом ".
    """
    if not text or len(text.strip()) < 10:
        return []

    # Режем ТОЛЬКО на предложения (.!?) и точки с запятой — безопасные границы.
    # НЕ дробим предложение по союзам (но/однако/however/whereas/при этом/...):
    # противительные и уступительные клаузы несут реальную позицию автора, их отрыв
    # искажает мысль (фрагменту "X" из "X, однако это не доказано" подбиралась цитата,
    # ПОДТВЕРЖДАЮЩАЯ X — неверно). Предложение = атомарная единица мысли автора.
    sentences = re.split(r'(?<=[.!?])\s+|\s*;\s+', text.strip())

    claims = []
    for sent in sentences:
        sent = sent.strip().rstrip('.,;:')
        if sent and len(sent) >= 15:
            claims.append(sent)

    # Дедуп
    seen = set()
    out = []
    for c in claims:
        cl = c.lower().strip()
        if cl in seen:
            continue
        seen.add(cl)
        out.append(c)
    return out[:30]  # cap


# ── verbatim quote check ────────────────────────────────────────────────────
def _normalize(s: str) -> str:
    """Нормализация для verbatim-match: lowercase + collapse whitespace."""
    return re.sub(r'\s+', ' ', s.lower().strip())


def find_verbatim_quote(claim: str, evidence_text: str,
                       min_words: int = 6, max_words: int = 40) -> str | None:
    """Ищет в evidence_text фрагмент похожий на claim. Возвращает дословный
    фрагмент из evidence_text если найдено, иначе None.

    Алгоритм: ищем самую длинную общую подстроку (на уровне слов) между claim и evidence.
    """
    if not claim or not evidence_text:
        return None

    claim_n = _normalize(claim)
    ev_n = _normalize(evidence_text)
    claim_words = claim_n.split()
    ev_words = ev_n.split()
    if not claim_words or not ev_words:
        return None

    # Маппинг indices обратно к оригиналу evidence
    ev_words_orig = evidence_text.split()
    # Длины могут различаться из-за collapse — но для простоты используем normalized

    # Динамическое программирование: longest common subsequence по словам
    # (приближение — для скорости берём substring-match на N-граммах)
    best_match = None
    best_len = 0
    n_words = len(ev_words)
    for n in range(min(max_words, len(claim_words)), min_words - 1, -1):
        # Скользящее окно claim шириной n
        for i in range(len(claim_words) - n + 1):
            window = " ".join(claim_words[i:i + n])
            if window in ev_n:
                # Нашли — извлекаем из оригинала
                idx = ev_n.find(window)
                # Восстанавливаем оригинальный текст: грубо по позициям пробелов
                # Берём соответствующий slice из evidence_text
                # (упрощённо — найдём с regex без учёта case)
                pattern = re.compile(re.escape(window), re.I)
                m = pattern.search(evidence_text)
                if m:
                    return m.group(0)
                return window
        # Если нашли хоть что-то длинное, можем остановиться
    return best_match


# ── relation classifier (LLM-based, fallback heuristic) ─────────────────────
RELATION_MARKERS = {
    "contradicts": [
        "не подтвержда", "опроверга", "противоречит", "however", "but", "conversely",
        "однако", "наоборот", "false", "incorrect", "wrong"
    ],
    "qualifies": [
        "уточня", "при условии", "ограничен", "limit", "conditional", "if", "when",
        "depends", "контекст"
    ],
    "limits": [
        "только", "лишь", "ограничен", "only", "limited to", "constrained",
        "не во всех случаях", "недостаточн"
    ],
    "disputes": [
        "спорн", "критик", "controversial", "disputed", "debate", "skeptic",
        "сомнительн", "не доказан"
    ],
}


def classify_relation(claim: str, evidence_text: str, score: float = 0.0,
                      overlap: float | None = None) -> str:
    """Классификация отношения evidence к claim.
    Возвращает: supports | qualifies | limits | contradicts | disputes.

    ВАЖНО: «supports» («Подтверждает») присваиваем ТОЛЬКО при высокой релевантности
    (score>=0.80) — раньше дефолт был слепой «supports», из-за чего нерелевантные,
    оторванные от контекста источники помечались «Подтверждает». При средней
    релевантности — честное «qualifies» («Уточняет»: относится к теме, но не прямое
    подтверждение). Маркеры противоречия/уточнения в тексте имеют приоритет.
    """
    ev_lower = (evidence_text or "").lower()
    for relation, markers in RELATION_MARKERS.items():
        for m in markers:
            if m in ev_lower:
                return relation
    if overlap is None:
        overlap = _overlap_ratio(claim, evidence_text)
    # «Подтверждает» только при ВЫСОКОЙ релевантности И реальном пересечении слов
    # (иначе шум с score 0.86 «подтверждал» что угодно). Иначе — «Уточняет».
    if score >= 0.80 and overlap >= _OVERLAP_SUPPORT:
        return "supports"
    return "qualifies"


# -- LLM re-ranker: domain match + stance (claim-based evidence) --
_RERANK_SYSTEM = (
    "Ты — строгий оценщик доказательных цитат для научного/юридического текста. "
    "Для каждого источника-кандидата определи: относится ли он к ОБЛАСТИ тезиса и какова ПОЗИЦИЯ.\n"
    "1) Определи область/тему тезиса из контекста абзаца (право/медицина/IT/...).\n"
    "2) stance: supports (прямо подтверждает) | contradicts (спорит/иной подход) | "
    "qualifies (уточняет условия/ограничения) | background_only (общий фон, не доказывает) | "
    "irrelevant (не относится к теме).\n"
    "ЗАПРЕЩЕНО ставить supports/contradicts/qualifies источнику из ДРУГОЙ области "
    "(напр. школьная безопасность, пищевая химия/масло, лингвистика, общая педагогика — "
    "для юр.тезиса о цифровом обыске). Такие → irrelevant.\n"
    "Совпадение отдельных слов («безопасность», «данные», «минимизация») НЕ делает источник "
    "релевантным — нужна смысловая связь с ПОЛНЫМ тезисом.\n"
    "include=true ТОЛЬКО если stance∈{supports,contradicts,qualifies} И domain_match>=70.\n"
    "Верни СТРОГО JSON-массив без markdown, по объекту на кандидата: "
    '[{"i":<номер>,"domain_match":0-100,"stance":"...","include":true/false,"reason":"кратко"}]'
)


def _rerank_llm_call(system: str, user: str, max_tokens: int = 1200) -> str | None:
    """Single LLM call for re-ranking (Anthropic-format, claude-haiku)
    -> groq-70b (fast fallback) -> Gemini."""
    if httpx is None:
        return None
    try:
        from config import (ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL, ANTHROPIC_MODEL,
                             GEMINI_API_KEY, GEMINI_MODEL)
    except Exception:
        return None
    # 0) Claude relay (Anthropic-format) — primary provider.
    if ANTHROPIC_API_KEY:
        try:
            r = httpx.post(
                f"{ANTHROPIC_BASE_URL.rstrip('/')}/v1/messages",
                headers={"x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01",
                         "content-type": "application/json"},
                json={"model": ANTHROPIC_MODEL, "max_tokens": max_tokens, "temperature": 0,
                      "system": system, "messages": [{"role": "user", "content": user}]},
                timeout=45,
            )
            r.raise_for_status()
            return "".join(b.get("text", "") for b in r.json().get("content", []))
        except Exception as e:
            print(f"[citation rerank] claude-relay failed: {e}")
    # 1) groq — быстрый фолбэк (~1с), llama-3.3-70b, ротация пула ключей (GROQ_API_KEYS, 429→next)
    _gkeys = [k.strip() for k in (os.getenv("GROQ_API_KEYS") or os.getenv("GROQ_API_KEY", "")).split(",") if k.strip()]
    for _gk in _gkeys:
        try:
            r = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {_gk}", "content-type": "application/json"},
                json={"model": os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile"),
                      "max_tokens": max_tokens, "temperature": 0,
                      "messages": [{"role": "system", "content": system},
                                   {"role": "user", "content": user}]},
                timeout=30,
            )
            if r.status_code == 429:
                continue  # ключ упёрся в лимит → следующий
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"]
        except Exception as e:
            print(f"[citation rerank] groq key failed: {e}")
            continue
    # 2) Gemini — последний фолбэк
    if GEMINI_API_KEY:
        try:
            r = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent",
                params={"key": GEMINI_API_KEY}, headers={"content-type": "application/json"},
                json={"systemInstruction": {"parts": [{"text": system}]},
                      "contents": [{"parts": [{"text": user}]}],
                      "generationConfig": {"maxOutputTokens": max_tokens, "temperature": 0}},
                timeout=45,
            )
            r.raise_for_status()
            return r.json()["candidates"][0]["content"]["parts"][0]["text"]
        except Exception as e:
            print(f"[citation rerank] gemini failed: {e}")
    return None


def llm_rerank_claim(claim: str, parent_context: str, candidates: list[dict]) -> dict | None:
    """Реранк кандидатов через LLM: домен + stance. Возвращает {номер(1-based): verdict}
    или None если LLM недоступен (тогда вызывающий падает в лексический фолбэк)."""
    if not candidates:
        return {}
    lines = []
    for i, h in enumerate(candidates, 1):
        title = (h.get("title") or "")[:110]
        snip = re.sub(r"\s+", " ", (h.get("text") or ""))[:280]  # короче → под TPM-лимит groq
        lines.append(f"[{i}] {title}\n{snip}")
    user = (
        f"ТЕЗИС: {claim}\n\n"
        f"КОНТЕКСТ АБЗАЦА (для понимания области/смысла): {parent_context[:1500]}\n\n"
        f"КАНДИДАТЫ:\n" + "\n\n".join(lines) +
        f"\n\nОцени все {len(candidates)} кандидатов. Только JSON-массив:"
    )
    out = _rerank_llm_call(_RERANK_SYSTEM, user, max_tokens=min(180 * len(candidates) + 300, 2500))
    if not out:
        return None
    m = re.search(r"\[[\s\S]*\]", out)
    if not m:
        return None
    try:
        arr = json.loads(m.group(0))
    except Exception:
        return None
    verdicts = {}
    for v in arr:
        try:
            verdicts[int(v["i"])] = v
        except Exception:
            continue
    return verdicts


# ── translation helper ──────────────────────────────────────────────────────
def needs_translation(claim_lang: str, evidence_lang: str) -> bool:
    """Нужен ли перевод evidence для отображения рядом с claim."""
    if not claim_lang or not evidence_lang:
        return False
    return claim_lang.lower()[:2] != evidence_lang.lower()[:2]


# ── insertion variants ──────────────────────────────────────────────────────
def build_insertion_text(claim: str, fragment: str | None, source_meta: dict,
                         insertion_type: str = "paraphrase") -> str:
    """Создаёт готовый текст для вставки в текст пользователя.

    insertion_type:
      - direct_quote: «...» (Author, Year, p. X)
      - paraphrase: <тезис пользователя> (Author, Year)
      - support: <claim> (Author, Year)
    """
    authors = (source_meta.get("authors") or "Аноним").split(",")[0].strip()
    # APA-style "(Smith & Johnson, 2022, p. 45)" — пропускаем год если его нет
    year = source_meta.get("year")
    pages = source_meta.get("pages") or ""
    page_part = f", p. {pages}" if pages and insertion_type == "direct_quote" else ""
    if year:
        cite_ref = f"({authors}, {year}{page_part})"
    else:
        cite_ref = f"({authors}{page_part})"

    if insertion_type == "direct_quote" and fragment:
        return f'«{fragment.strip()}» {cite_ref}'
    # paraphrase / support: возвращаем claim + цитата
    return f"{claim.rstrip('.')} {cite_ref}."


# ── main pipeline ───────────────────────────────────────────────────────────
def find_citations_for_text(
    user_text: str,
    claim_lang: str = "ru",
    citation_style: str = "apa7",
    domain: str | None = None,
    source_types: list[str] | None = None,
    languages: list[str] | None = None,
    period: str = "all",
    search_func=None,
    embed_func=None,
    format_citation_fn=None,   # обычно format_citation из bibliography.py
    enrich_func=None,           # обычно fetch_articles_meta из db.py
    filter_uz: bool = False,    # по умолчанию маскируем бренд, статьи оставляем
    top_k_per_claim: int = 5,
    min_verbatim_words: int = 6,
    research_question: str | None = None,  # тема/вопрос исследования — смещает поиск
) -> dict:
    """Находит цитаты/парафразы для каждого atomic claim из user_text.

    Returns:
        {
          "claims": [
            {
              "claim_text": "...",
              "evidence": [
                {
                  "source": { ...metadata, citation, doi, ... },
                  "relation": "supports" | "qualifies" | ...,
                  "fragment": "<кусок из evidence_text для отображения>",
                  "direct_quote": "<verbatim если найден, иначе null>",
                  "context_before": "...",
                  "context_after": "...",
                  "needs_translation": bool,
                  "insertion": {
                      "direct_quote": "<готовый текст>" | null,
                      "paraphrase": "<готовый текст>",
                  },
                  "warnings": [...],
                },
                ...
              ],
              "recommendation": "direct_quote" | "paraphrase" | "no_match",
            },
            ...
          ],
          "total_claims": int,
          "total_evidence": int,
          "soft_warnings": [...]  # категоричные формулировки / etc.
        }
    """
    if not search_func or not embed_func:
        raise ValueError("search_func and embed_func required")

    claims = split_claims(user_text)
    if not claims:
        return {
            "claims": [],
            "total_claims": 0,
            "total_evidence": 0,
            "soft_warnings": ["Не удалось выделить ни одного утверждения из текста"],
        }

    # Soft warning: слишком категоричный тезис
    soft_warnings = []
    if any(re.search(r"полностью реш|единственн|всегда|никогда|100%", user_text.lower()) for _ in [0]):
        soft_warnings.append({
            "code": "too_categorical",
            "message": "Формулировка слишком категорична. Источники, скорее, "
                       "будут показывать частичное подтверждение или ограничения.",
        })

    def _process_one_claim(claim_text):
        _ev_count = 0
        # Search evidence
        try:
            # Если задан вопрос исследования — подмешиваем его в запрос ретривера,
            # чтобы evidence был релевантен теме (verbatim/relation считаем по чистому claim).
            query_text = (f"{research_question.strip()}. {claim_text}"
                          if research_question and research_question.strip()
                          else claim_text)
            # -- Multi-query (stage 4) --
            # Один запрос находит только ПОХОЖЕЕ (поддержку). Добавляем варианты,
            # смещающие выдачу к опровергающим и уточняющим источникам → шире recall,
            # а реальную позицию определит LLM-реранк ниже.
            query_variants = [
                query_text,
                # один доп.запрос со смещением к опровержению И уточнению (recall opposing/qualifying)
                f"{query_text}. Критика, иной подход, недостатки, ограничения и условия применения, оговорки, исключения",
            ]
            _seen_q, pool = set(), []
            for qv in query_variants:
                try:
                    qres = search_func(embed_func(qv), top_k=max(top_k_per_claim * 2, 8))
                except Exception as _qe:
                    print(f"[citation_import] subquery err: {_qe}")
                    qres = []
                for _h in qres:
                    _key = _h.get("article_id") or (_h.get("title") or "").strip().lower()[:80]
                    if _key in _seen_q:
                        continue
                    _seen_q.add(_key)
                    pool.append(_h)
            pool.sort(key=lambda r: float(r.get("score", 0) or 0), reverse=True)
            relevant = [h for h in pool if float(h.get("score", 0) or 0) >= MIN_RELEVANCE]
            # Если выше порога ничего — 1 лучший как СЛАБЫЙ кандидат, claim → no_match.
            low_conf_only = not relevant
            hits = relevant if relevant else pool[:1]
        except Exception as e:
            print(f"[citation_import] search err: {e}")
            hits = []

        # Enrichment (year/abstract/doi/volume/pages + journal_id for UZ-filter)
        if enrich_func is not None and hits:
            try:
                aids = [h["article_id"] for h in hits
                        if isinstance(h.get("article_id"), int)]
                meta = enrich_func(aids) if aids else {}
                for h in hits:
                    aid = h.get("article_id")
                    if not isinstance(aid, int):
                        continue
                    m = meta.get(aid)
                    if not m:
                        continue
                    if not h.get("year") and m.get("year"): h["year"] = m["year"]
                    if not h.get("doi") and m.get("doi"):    h["doi"] = m["doi"]
                    if not h.get("volume") and m.get("volume"): h["volume"] = m["volume"]
                    if not h.get("pages") and m.get("pages"):   h["pages"] = m["pages"]
                    if not h.get("journal") and m.get("journal_name"):
                        h["journal"] = m["journal_name"]
                    if not h.get("authors") and m.get("authors_list"):
                        h["authors"] = ", ".join(m["authors_list"])
                    if m.get("abstract"): h["abstract"] = m["abstract"]
                    if m.get("is_uz_source"): h["_is_uz"] = True
            except Exception as e:
                print(f"[citation_import] enrich err: {e}")

        # Local-first DOI: дополнить из OpenAlex 492M (год/журнал/oa_url + верификация) для hits с DOI
        try:
            from reference_check import _local_doi_lookup
            for h in hits:
                doi = (h.get("doi") or "").strip()
                if not doi or (h.get("year") and h.get("journal") and h.get("oa_url")):
                    continue
                oa = _local_doi_lookup(doi)
                if not oa:
                    continue
                if not h.get("year") and oa.get("year"):       h["year"] = oa["year"]
                if not h.get("journal") and oa.get("journal"): h["journal"] = oa["journal"]
                if not h.get("authors") and oa.get("authors"): h["authors"] = oa["authors"]
                if not h.get("oa_url") and oa.get("oa_url"):    h["oa_url"] = oa["oa_url"]
                h["_doi_verified"] = True
        except Exception as e:
            print(f"[citation_import] local-doi enrich err: {e}")

        # UZ-источники: либо drop полностью (filter_uz=True), либо маскируем
        # бренд (default) — статьи остаются, в библиографии нейтральная метка.
        from bibliography import (_is_uz_by_journal_name, mask_uz_journal,
                                  strip_index_codes, normalize_authors_str,
                                  normalize_title)
        if filter_uz:
            hits = [h for h in hits
                    if not h.get("_is_uz") and not _is_uz_by_journal_name(h)]
        else:
            for h in hits:
                mask_uz_journal(h)

        # Чистка артефактов PDF-экстракции: УДК/ББК/МРНТИ/DOI-коды, а также
        # должности/учреждения/PDF-колонтитулы ("PAGE NO. -", "Student:", номер
        # конференции...) и куски заголовка, вклеенные в author — та же логика,
        # что и в build_bibliography (bibliography.py), чтобы результат этого
        # инструмента не показывал такой же «сырой» мусор в источнике.
        for h in hits:
            if h.get("title"):
                h["title"] = normalize_title(strip_index_codes(h["title"]))
            if h.get("authors"):
                h["authors"] = normalize_authors_str(
                    strip_index_codes(h["authors"]), h.get("title") or "")

        # Filter
        if source_types:
            hits = [h for h in hits if h.get("source_type") in source_types]
        if languages:
            from bibliography import _detect_language
            langs_set = {l.lower()[:2] for l in languages}
            if "all" not in langs_set:
                hits = [h for h in hits if _detect_language(h) in langs_set]

        # ── LLM-реранк всего пула: домен-матч + stance (claim-based, ТЗ). ──
        # user_text = parent_context (полный абзац) → модель понимает смысл и область.
        rerank_pool = hits[:5]  # меньше кандидатов → быстрее relay-вызов (claude-haiku)
        verdicts = llm_rerank_claim(claim_text, user_text, rerank_pool)
        _STANCE2REL = {"supports": "supports", "contradicts": "contradicts", "qualifies": "qualifies"}
        max_evidence = max(top_k_per_claim * 3, 12)  # до ~5 на каждый из 3 блоков

        evidence_items = []
        for idx0, h in enumerate(rerank_pool, 1):
            if len(evidence_items) >= max_evidence:
                break
            ev_text = h.get("text") or ""
            _sc = float(h.get("score", 0) or 0)
            overlap = _overlap_ratio(claim_text, ev_text)
            if verdicts is not None:
                # LLM решает: другая область / background_only / irrelevant → пропуск
                v = verdicts.get(idx0)
                if not v or not v.get("include") or v.get("stance") not in _STANCE2REL:
                    continue
                relation = _STANCE2REL[v["stance"]]
            else:
                # Fallback (LLM недоступен): лексический гейт + грубая классификация
                if overlap < _OVERLAP_DROP and _sc < 0.92:
                    continue
                relation = classify_relation(claim_text, ev_text, _sc, overlap)
            verbatim = find_verbatim_quote(claim_text, ev_text, min_words=min_verbatim_words)

            # Citation
            cit = format_citation_fn(h, citation_style) if format_citation_fn else (h.get("title") or "")

            # Context
            ctx_before, ctx_after = "", ""
            if verbatim and ev_text:
                idx = ev_text.lower().find(verbatim.lower())
                if idx > 0:
                    ctx_before = ev_text[max(0, idx - 150):idx].strip()
                if idx >= 0:
                    end = idx + len(verbatim)
                    ctx_after = ev_text[end:end + 150].strip()

            need_tx = needs_translation(claim_lang, h.get("language") or "")

            # Warnings per evidence
            ev_warnings = []
            if not verbatim:
                ev_warnings.append({
                    "code": "no_verbatim_quote",
                    "message": "Точная цитата не найдена. Рекомендуется парафраз.",
                })
            if not h.get("doi") and h.get("source_type") in ("article", "scholarly"):
                ev_warnings.append({"code": "no_doi",
                                    "message": "У источника нет DOI"})
            sc = float(h.get("score", 0) or 0)
            if 0 < sc < 0.8:
                ev_warnings.append({"code": "low_relevance",
                                    "message": "Низкая релевантность — проверьте"})

            insertion = {
                "paraphrase":   build_insertion_text(claim_text, None, h, "paraphrase"),
                "direct_quote": (build_insertion_text(claim_text, verbatim, h, "direct_quote")
                                 if verbatim else None),
            }

            evidence_items.append({
                "source": {
                    **{k: v for k, v in h.items() if k != "text"},
                    "citation": cit,
                },
                "relation": relation,
                "fragment": (ev_text[:400] if not verbatim else verbatim),
                "direct_quote": verbatim,
                "context_before": ctx_before,
                "context_after":  ctx_after,
                "needs_translation": need_tx,
                "insertion": insertion,
                "warnings": ev_warnings,
            })
            _ev_count += 1

        # Recommendation
        if not evidence_items or (verdicts is None and low_conf_only):
            # Нет релевантных источников (LLM всё отсёк по домену/stance, либо в
            # фолбэке ничего выше порога) — честно «Подходящих источников нет».
            recommendation = "no_match"
        elif any(e["direct_quote"] for e in evidence_items):
            recommendation = "direct_quote"
        else:
            recommendation = "paraphrase"

        # ТЗ: 3 блока — Подтверждает / Опровергает / Уточняет (до 5 в каждом)
        by_stance = {"supports": [], "contradicts": [], "qualifies": []}
        for ev in evidence_items:
            rel = ev.get("relation")
            if rel in by_stance and len(by_stance[rel]) < 5:
                by_stance[rel].append(ev)
        counts = {k: len(v) for k, v in by_stance.items()}

        return ({
            "claim_text": claim_text,
            "parent_context": (user_text or "")[:2000],  # ТЗ: сохраняем контекст абзаца
            "evidence": evidence_items,            # плоский список (обратная совместимость)
            "evidence_by_stance": by_stance,       # 3 блока для UI
            "counts": counts,
            "recommendation": recommendation,
        }, _ev_count)

    # Параллельная обработка claim'ов: relay медленный (~10-13с/вызов), последовательно
    # это сумма по всем claim. ThreadPool → wall-time ≈ один claim (вызовы I/O-bound).
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=min(4, max(1, len(claims)))) as _ex:
        _results = list(_ex.map(_process_one_claim, claims))
    out_claims = [r[0] for r in _results]
    total_evidence = sum(r[1] for r in _results)

    return {
        "claims": out_claims,
        "total_claims": len(claims),
        "total_evidence": total_evidence,
        "soft_warnings": soft_warnings,
    }
