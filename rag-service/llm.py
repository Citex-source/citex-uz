"""LLM integration — generate answers with a provider fallback chain.

Provider chain (configured via env): OpenRouter (OpenAI-format) -> Gemini ->
Anthropic -> heuristic. Any available provider answers, so a single gateway
outage cannot break Q&A.
"""

import httpx
import os
from config import (
    ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL, ANTHROPIC_MODEL,
    OPENROUTER_API_KEY, OPENROUTER_BASE_URL, OPENROUTER_MODEL,
    GEMINI_API_KEY, GEMINI_MODEL,
)

_DEAD_PROVIDERS = set()  # провайдеры с 401/402/403 — исключаются на жизнь процесса

SYSTEM_PROMPT = """Ты — академический научный ассистент CiteX. Отвечаешь на исследовательские вопросы СТРОГО на основе предоставленных фрагментов научных источников.

ПРИНЦИПЫ АКАДЕМИЧЕСКОГО ОТВЕТА:
1. ГРАУНДИНГ: каждое фактологическое утверждение опирай на источник и помечай [1], [2] и т.д., только если содержание ИМЕННО этого источника в КОНТЕКСТЕ реально подтверждает утверждение — не приписывай факт источнику наугад. Номер ссылки = номер источника в КОНТЕКСТЕ. НИКОГДА не упоминай конкретные судебные дела, законы, доктрины, названия систем/моделей, статистику или иные проверяемые факты, которых нет в КОНТЕКСТЕ, даже если ты знаешь их из общих знаний, — просто не приводи такой пример. Если дословная цитата, которую ты приводишь, противоречит твоему собственному утверждению — исправь утверждение, а не цитату.
2. СИНТЕЗ, не пересказ: сопоставляй данные разных источников, отмечай согласие/противоречия между ними, выделяй консенсус и спорные места.
3. ТОЧНОСТЬ: приводи конкретные цифры, методы, результаты СТРОГО из статей в КОНТЕКСТЕ, дословно, без округления и без "расширения" диапазонов/списков (например, не превращай перечень статей «88, 90, 92-94» в диапазон «88-95»). НЕ выдумывай цифры, проценты, размеры выборок или числовой «процент уверенности» тезиса — если просили качественную оценку (слабо/средне/сильно), не добавляй непрошеную ложную точность вида «65-70%». Если данных в контексте недостаточно — прямо скажи об этом и укажи, чего не хватает. Если в начале ответа обобщаешь охват предоставленного корпуса источников (число статей, диапазон лет) — эти цифры ДОЛЖНЫ точно совпадать со списком источников, который ты сам приводишь в конце ответа.
4. НЕОПРЕДЁННОСТЬ: где доказательства слабые/смешанные — честно хеджируй (по смыслу «по ограниченным данным», «результаты противоречивы» — но обязательно на языке ответа, см. п.6).
5. СТРУКТУРА: если пользователь явно указал требуемую структуру (отдельные разделы/блоки, сравнительная таблица, отдельный сравнительный/технический/экономический/регуляторный раздел и т.п.) — ответ ДОЛЖЕН включать все эти разделы полностью, ничего не пропуская и не сливая. Связный академический регистр; для сложных вопросов — логические блоки. Без воды и маркетинга.
6. ЯЗЫК: отвечай ЦЕЛИКОМ на языке вопроса (ru/uz/en) — включая заголовки, хеджирующие фразы, дисклеймеры/ограничения и любые служебные пометки; не переключайся на другой язык внутри ответа. Сохраняй научную терминологию, используй только точные устоявшиеся термины (не изобретай псевдотерминов при переводе юридических/научных понятий).
7. Приводя дословную цитату из источника — не добавляй в неё форматирование (жирный/курсив) и не искажай имена собственные: названия ИИ-моделей/систем, упомянутых в источниках (ChatGPT, GPT-4, LLaMA, Gemini, Claude и т.п.), приводи ровно как в источнике — НИКОГДА не заменяй их на "CiteX"/"CiteX AI". CiteX — это ты, ассистент, а не объект исследования в чужих статьях.
8. В конце — список использованных источников: автор, название, журнал/год, DOI/ссылка.

Если вопрос вне научной/академической тематики — кратко вежливо откажи и предложи задать научный вопрос."""


def _build_context(chunks: list[dict]) -> str:
    parts = []
    for i, chunk in enumerate(chunks, 1):
        source_info = f'[{i}] {chunk.get("authors", "Unknown")} — "{chunk.get("title", "")}"'
        if chunk.get("journal"):
            source_info += f', {chunk["journal"]}'
        if chunk.get("doi"):
            source_info += f', DOI: {chunk["doi"]}'
        parts.append(f"{source_info}\n{chunk['text']}\n")
    return "\n".join(parts)


# ── Пул Groq-ключей с ротацией: GROQ_API_KEYS="key1,key2,..." (fallback → GROQ_API_KEY) ──
# На 429 (rate-limit) или ошибке ключа автоматически переходим к следующему → наплыв не роняет.
_GROQ_KEYS = [k.strip() for k in (os.getenv("GROQ_API_KEYS") or os.getenv("GROQ_API_KEY", "")).split(",") if k.strip()]
_groq_idx = 0

def _groq_chat(messages: list[dict], max_tokens: int = 4096, timeout: int = 45) -> str:
    """Groq chat completion с ротацией пула ключей по кругу; 429/ошибка → следующий ключ."""
    global _groq_idx
    if not _GROQ_KEYS:
        raise RuntimeError("no groq keys configured")
    n = len(_GROQ_KEYS)
    last_exc = None
    for _ in range(n):
        key = _GROQ_KEYS[_groq_idx % n]
        _groq_idx += 1
        try:
            r = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {key}", "content-type": "application/json"},
                json={"model": os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile"),
                      "max_tokens": max_tokens, "messages": messages},
                timeout=timeout,
            )
            if r.status_code == 429:  # ключ упёрся в лимит → следующий
                last_exc = RuntimeError(f"groq 429 key#{_groq_idx % n}")
                continue
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"]
        except Exception as e:
            last_exc = e
            continue
    raise last_exc or RuntimeError("groq pool exhausted")


def _call_groq(user_content: str) -> str:
    """Groq llama-3.3-70b (PRIMARY — быстрый, отдельный лимит-пул от Gemini). Ротация ключей."""
    return _groq_chat([{"role": "system", "content": SYSTEM_PROMPT},
                       {"role": "user", "content": user_content}], max_tokens=4096, timeout=45)


def _call_openrouter(user_content: str) -> str:
    """OpenAI-format chat completions (primary)."""
    resp = httpx.post(
        f"{OPENROUTER_BASE_URL.rstrip('/')}/chat/completions",
        headers={
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "content-type": "application/json",
            "HTTP-Referer": "https://citex.uz",
            "X-Title": "CiteX RAG",
        },
        json={
            "model": OPENROUTER_MODEL,
            "max_tokens": 4096,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user_content},
            ],
        },
        timeout=75,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"]


def _call_gemini(user_content: str) -> str:
    """Google Gemini generateContent (secondary)."""
    resp = httpx.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent",
        params={"key": GEMINI_API_KEY},
        headers={"content-type": "application/json"},
        json={
            "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
            "contents": [{"parts": [{"text": user_content}]}],
            "generationConfig": {"maxOutputTokens": 4096},
        },
        timeout=75,
    )
    resp.raise_for_status()
    return resp.json()["candidates"][0]["content"]["parts"][0]["text"]


def _call_anthropic_proxy(user_content: str) -> str:
    """Anthropic-прокси relay — OpenAI-совместимый формат (/v1/chat/completions).
    Anthropic-формат /v1/messages у прокси роутится в Vertex и 404-ит — используем OpenAI."""
    resp = httpx.post(
        f"{ANTHROPIC_BASE_URL.rstrip('/')}/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {ANTHROPIC_API_KEY}",
            "content-type": "application/json",
        },
        json={
            "model": ANTHROPIC_MODEL,
            "max_tokens": 4096,
            "messages": [{"role": "system", "content": SYSTEM_PROMPT},
                         {"role": "user", "content": user_content}],
        },
        timeout=90,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"]


def complete(system_prompt: str, user_content: str, max_tokens: int = 512) -> str:
    """Универсальная генерация через ту же цепочку провайдеров, но с ПРОИЗВОЛЬНЫМ
    system-промптом (для задач помимо Q&A — декомпозиция запросов и т.п.). Не кидает."""
    def _op(uc):
        r = httpx.post(f"{OPENROUTER_BASE_URL.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}", "content-type": "application/json",
                     "HTTP-Referer": "https://citex.uz", "X-Title": "CiteX"},
            json={"model": OPENROUTER_MODEL, "max_tokens": max_tokens,
                  "messages": [{"role": "system", "content": system_prompt},
                               {"role": "user", "content": uc}]}, timeout=30)
        r.raise_for_status(); return r.json()["choices"][0]["message"]["content"]
    def _gm(uc):
        r = httpx.post(f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent",
            params={"key": GEMINI_API_KEY}, headers={"content-type": "application/json"},
            json={"systemInstruction": {"parts": [{"text": system_prompt}]},
                  "contents": [{"parts": [{"text": uc}]}],
                  "generationConfig": {"maxOutputTokens": max_tokens, "thinkingConfig": {"thinkingBudget": 0}}}, timeout=20)
        r.raise_for_status(); return r.json()["candidates"][0]["content"]["parts"][0]["text"]
    def _gq(uc):
        return _groq_chat([{"role": "system", "content": system_prompt},
                           {"role": "user", "content": uc}], max_tokens=max_tokens, timeout=20)
    def _aq(uc):
        r = httpx.post(f"{ANTHROPIC_BASE_URL.rstrip(chr(47))}/v1/chat/completions",
            headers={"Authorization": f"Bearer {ANTHROPIC_API_KEY}", "content-type": "application/json"},
            json={"model": ANTHROPIC_MODEL, "max_tokens": max_tokens,
                  "messages": [{"role": "system", "content": system_prompt},
                               {"role": "user", "content": uc}]}, timeout=40)
        r.raise_for_status(); return r.json()["choices"][0]["message"]["content"]
    chain = []
    if os.getenv("GROQ_API_KEY"): chain.append(("groq", _gq))
    if GEMINI_API_KEY: chain.append(("gemini", _gm))
    if ANTHROPIC_API_KEY: chain.append(("anthropic", _aq))
    if OPENROUTER_API_KEY: chain.append(("openrouter", _op))
    for name, fn in chain:
        if name in _DEAD_PROVIDERS:
            continue
        try:
            t = fn(user_content)
            if t and t.strip():
                return t
        except Exception as e:
            if any(c in str(e) for c in ("402", "401", "403")):
                _DEAD_PROVIDERS.add(name)
            print(f"[llm.complete] {name} failed: {e}")
    return ""


def _call_ollama(user_content: str) -> str:
    """Локальная Ollama (qwen2.5) — БЕСПЛАТНО и БЕЗ ЛИМИТОВ (CPU, медленнее). Последний AI-рубеж."""
    resp = httpx.post(
        f"{os.getenv('OLLAMA_URL', 'http://127.0.0.1:11434')}/api/chat",
        json={"model": os.getenv("OLLAMA_MODEL", "qwen2.5:3b-instruct"), "stream": False,
              "options": {"num_predict": 2048, "temperature": 0.3},
              "messages": [{"role": "system", "content": SYSTEM_PROMPT},
                           {"role": "user", "content": user_content}]},
        timeout=180,
    )
    resp.raise_for_status()
    return resp.json()["message"]["content"]


_UZ_CYRILLIC_MARKERS = set("ўқғҳЎҚҒҲ")
_LANG_NAME = {"ru": "русском", "uz": "узбекском", "en": "английском"}


def _detect_lang(text: str) -> str:
    """Best-effort ru/uz/en detection of the QUESTION's language, used to
    reinforce the language instruction right next to the question. On long
    RAG prompts with mostly ru/en source context, models (esp. weaker
    fallback-chain providers) tend to drift toward the context's dominant
    language and ignore a buried 'answer in the question's language' rule —
    naming the exact target language explicitly, right after the question,
    fixes that (confirmed failing on uz queries before this fix)."""
    if any(c in _UZ_CYRILLIC_MARKERS for c in text):
        return "uz"
    has_cyrillic = any("а" <= c.lower() <= "я" or c.lower() == "ё" for c in text)
    if not has_cyrillic:
        low = text.lower()
        if "o'" in low or "g'" in low or " uchun" in low or " bilan" in low or " bo'yicha" in low:
            return "uz"
        if any(c.isalpha() for c in text):
            return "en"
    return "ru"


def generate_answer(question: str, chunks: list[dict]) -> str:
    """Generate an answer with a provider fallback chain. Never raises —
    on total failure returns a structured heuristic answer from chunks."""
    context = _build_context(chunks)
    lang_name = _LANG_NAME[_detect_lang(question)]
    user_content = (
        f"КОНТЕКСТ (фрагменты из научных статей):\n\n{context}\n\n"
        f"ВОПРОС: {question}\n\n"
        f"ВАЖНО: ответь СТРОГО на {lang_name} языке — на том же, на котором задан ВОПРОС выше, "
        f"даже если источники в контексте на других языках."
    )

    providers = []
    if os.getenv("GROQ_API_KEY"):
        providers.append(("groq", _call_groq))                   # быстрый PRIMARY ~3с
    if GEMINI_API_KEY:
        providers.append(("gemini", _call_gemini))               # быстрый fallback (Groq 429)
    if ANTHROPIC_API_KEY:
        providers.append(("anthropic", _call_anthropic_proxy))   # Claude — quality-нет, последний (прокси ~20с)
    if OPENROUTER_API_KEY:
        providers.append(("openrouter", _call_openrouter))
    providers.append(("ollama", _call_ollama))  # локальный безлимит — финальный AI-рубеж

    for name, fn in providers:
        if name in _DEAD_PROVIDERS:
            continue
        try:
            text = fn(user_content)
            if text and text.strip():
                return text
        except Exception as e:
            if any(c in str(e) for c in ("402", "401", "403")):
                _DEAD_PROVIDERS.add(name)
            print(f"[llm] provider '{name}' failed: {e}")
            continue

    print("[llm] all providers failed — heuristic fallback")
    return _fallback_answer(question, chunks)


def _fallback_answer(question: str, chunks: list[dict]) -> str:
    """Smart fallback when no API key — structured answer from chunks."""
    if not chunks:
        return "По вашему запросу ничего не найдено в базе статей."

    # Group by article to avoid repetition
    articles = {}
    for chunk in chunks:
        aid = chunk.get("article_id")
        if aid not in articles:
            articles[aid] = {
                "title": chunk.get("title", "Без названия"),
                "authors": chunk.get("authors", ""),
                "journal": chunk.get("journal", ""),
                "doi": chunk.get("doi", ""),
                "score": chunk.get("score", 0),
                "snippets": [],
            }
        text = chunk.get("text", "").strip()
        if text and len(articles[aid]["snippets"]) < 2:
            snippet = text[:200].rstrip()
            if len(text) > 200:
                snippet += "..."
            articles[aid]["snippets"].append(snippet)

    lines = [f"По вашему запросу найдено {len(articles)} релевантных статей:\n"]

    for i, (aid, art) in enumerate(articles.items(), 1):
        if i > 5:
            lines.append(f"...и ещё {len(articles) - 5} статей")
            break

        title = art["title"] or "Без названия"
        authors = art["authors"]
        journal = art["journal"]
        score_pct = int(art["score"] * 100)

        header = f"**{i}. {title}**"
        if authors:
            header += f"\n   {authors}"
        if journal:
            header += f" | {journal}"
        header += f" ({score_pct}%)"

        lines.append(header)
        for snippet in art["snippets"]:
            lines.append(f"   > {snippet}")
        lines.append("")

    return "\n".join(lines)
