// Multi-provider LLM router: Claude relay → Groq → AIMETRO → OpenRouter
// Каждый pровайдер пробуется по очереди, при ошибке (network/429/413) идёт на след.
// Per-stage модели: ANALYSIS_MODEL / DRAFT_MODEL / FINAL_MODEL (fast → quality)

const env = process.env

// Каждый provider: {name, url, key, models: {fast, default, final}, format}
const providers = [
  // Relay — PRIMARY. OpenAI-format /v1/chat/completions works for BOTH
  // Claude and GPT models on this proxy (Anthropic /v1/messages rejects GPT), so the
  // answer model is fully env-driven via CLAUDE_RELAY_MODEL_*: claude-opus-4.7 for max
  // quality, or gpt-5.4 for ~50x faster answers (this branch tests GPT on pro/premium).
  env.CLAUDE_RELAY_API_KEY && {
    name: "claude-relay",
    url: `${(env.CLAUDE_RELAY_BASE_URL || "https://api.openai.com").replace(/\/$/, "")}/v1/chat/completions`,
    key: env.CLAUDE_RELAY_API_KEY,
    models: {
      fast: env.CLAUDE_RELAY_MODEL_FAST || "gpt-5.4",
      default: env.CLAUDE_RELAY_MODEL_DEFAULT || "gpt-5.4",
      final: env.CLAUDE_RELAY_MODEL_FINAL || "gpt-5.4",
    },
    format: "openai",
  },
  // Groq — secondary (быстрый, 14400 req/day free)
  env.GROQ_API_KEY && {
    name: "groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    key: env.GROQ_API_KEY,
    models: {
      fast: env.GROQ_FAST_MODEL || "llama-3.1-8b-instant",
      default: env.GROQ_MODEL || "llama-3.3-70b-versatile",
      final: env.GROQ_MODEL || "llama-3.3-70b-versatile",
    },
    format: "openai",
  },
  // Cerebras — disabled (429 daily limit, восстановится)
  env.CEREBRAS_API_KEY && {
    name: "cerebras",
    url: "https://api.cerebras.ai/v1/chat/completions",
    key: env.CEREBRAS_API_KEY,
    models: { fast: "gpt-oss-120b", default: "gpt-oss-120b", final: "gpt-oss-120b" },
    format: "openai",
  },
  // AIMETRO — Anthropic-compatible provider (optional)
  env.AIMETRO_API_KEY && env.AIMETRO_API_URL && !env.AIMETRO_API_URL.includes("groq.com") && !env.AIMETRO_API_URL.includes("openrouter") && {
    name: "aimetro",
    url: env.AIMETRO_API_URL,
    key: env.AIMETRO_API_KEY,
    models: {
      fast: env.AIMETRO_FAST_MODEL || "claude-haiku-4-5",
      default: env.AIMETRO_MODEL || "claude-haiku-4-5",
      final: env.AIMETRO_MODEL || "claude-opus-4-7",
    },
    format: "openai",
  },
  // OpenRouter — fallback (free models)
  env.OPENROUTER_API_KEY && {
    name: "openrouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    key: env.OPENROUTER_API_KEY,
    models: {
      fast: "openai/gpt-oss-20b:free",
      default: "openai/gpt-oss-120b:free",
      final: "openai/gpt-oss-120b:free",
    },
    format: "openai",
  },
].filter(Boolean)

console.log(`[llmRouter] Loaded ${providers.length} providers:`, providers.map(p => p.name).join(", "))

// Safety ceiling only — the real per-call limiter is the maxTokens the caller
// computes (opusAdjudicator: up to 12000). The old hard 4000 floor silently
// truncated long answers (rich prose + evidence table + full bibliography with
// DOIs) mid-sentence; raise it so the caller's budget wins. Configurable per
// deployment since some relay/underlying models cap completion tokens.
const OUTPUT_CEILING = Number(env.CITEX_MAX_OUTPUT_TOKENS) || 16000

async function callProviderOpenAI(p, model, system, messages, maxTokens, signal) {
  const body = {
    model,
    messages: [
      { role: "system", content: system },
      ...messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content || m.text || "" })),
    ],
    max_tokens: Math.min(maxTokens, OUTPUT_CEILING),
  }
  const resp = await fetch(p.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${p.key}` },
    body: JSON.stringify(body),
    signal,
  })
  if (!resp.ok) {
    const err = await resp.text().catch(() => "")
    throw new Error(`${p.name} ${resp.status}: ${err.slice(0, 200)}`)
  }
  const data = await resp.json()
  const text = data.choices?.[0]?.message?.content || data.choices?.[0]?.message?.reasoning_text || ""
  const fr = data.choices?.[0]?.finish_reason
  return { text, provider: p.name, model, finishReason: fr, truncated: fr === "length" }
}

async function callProviderAnthropic(p, model, system, messages, maxTokens, signal) {
  // Anthropic Messages API shape: system отдельным полем, messages — user/assistant only
  const body = {
    model,
    max_tokens: Math.min(maxTokens, OUTPUT_CEILING),
    system: system || undefined,
    messages: messages.map(m => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content || m.text || "",
    })),
  }
  const resp = await fetch(p.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": p.key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!resp.ok) {
    const err = await resp.text().catch(() => "")
    throw new Error(`${p.name} ${resp.status}: ${err.slice(0, 200)}`)
  }
  const data = await resp.json()
  // content: [{type:"text", text:"..."}] (Anthropic Messages API)
  const text = (data.content || []).map(b => b.text || "").join("").trim()
  const truncated = data.stop_reason === "max_tokens"
  return { text, provider: p.name, model, finishReason: truncated ? "length" : data.stop_reason, truncated }
}

async function callProvider(p, model, system, messages, maxTokens, signal) {
  if (p.format === "anthropic") return callProviderAnthropic(p, model, system, messages, maxTokens, signal)
  return callProviderOpenAI(p, model, system, messages, maxTokens, signal)
}

// Per-stage provider ordering:
//   "fast"    — Groq → Claude → OpenRouter   (analysis, humanizer; нужны мс)
//   "default" — Claude → Groq → OpenRouter   (adjudicator/main; нужно качество)
//   "final"   — Claude → Groq → OpenRouter   (final draft; качество > скорости)
function orderForStage(stage, tier) {
  const byName = Object.fromEntries(providers.map(p => [p.name, p]))
  const groq = byName["groq"]
  const claude = byName["claude-relay"]
  const cere = byName["cerebras"]
  const aim = byName["aimetro"]
  const openr = byName["openrouter"]
  let order = []
  // Ordering is stage-based: relay-first for the answer (default/final), groq-first for
  // fast internal stages. Tier selects the relay MODEL (see routedCall), NOT the provider
  // order: pro/premium → opus, free/standard → CLAUDE_RELAY_MODEL_CHEAP (e.g. gpt-5.5).
  if (stage === "fast") {
    order = [groq, claude, cere, aim, openr]
  } else {
    order = [claude, groq, cere, aim, openr]
  }
  return order.filter(Boolean)
}

// stage: "fast" | "default" | "final"; tier: "free"|"standard"|"pro"|null
// withMeta: when true, resolve to { text, finishReason, truncated, provider } so the
// caller (opusAdjudicator) can detect a length-truncated answer and continue it.
// Default false → returns the bare string (back-compat for the ~11 string call sites).
export async function routedCall(stage, system, messages, maxTokens = 2500, signal = null, tier = null, withMeta = false) {
  let lastErr = null
  const order = orderForStage(stage, tier)
  // Оценка входа: groq free/on_demand 8b лимитит ~6k tok/запрос → на большом входе
  // пропускаем groq (иначе 413 + впустую раунд-трип → медленный fallback). ~4 симв/токен.
  const approxTokens = Math.ceil(((system || "").length +
    messages.reduce((a, m) => a + ((m.content || m.text || "").length), 0)) / 4)
  for (const p of order) {
    if (p.name === "groq" && approxTokens > 5500) continue
    let model = p.models[stage] || p.models.default
    // Tier selects the relay model: free/standard get the cheaper/faster CHEAP model
    // (e.g. gpt-5.5); pro/premium keep the provider's configured model (e.g. opus-4.8).
    if (p.name === "claude-relay" && (tier === "free" || tier === "standard") && env.CLAUDE_RELAY_MODEL_CHEAP) {
      model = env.CLAUDE_RELAY_MODEL_CHEAP
    }
    const t0 = Date.now()
    try {
      const r = await callProvider(p, model, system, messages, maxTokens, signal)
      if (r.text) {
        if (process.env.LLM_DEBUG === "on") console.log(`[llmRouter] ${p.name}/${model} stage=${stage} ${Date.now()-t0}ms${r.truncated ? " TRUNCATED(length)" : ""}`)
        return withMeta ? { text: r.text, finishReason: r.finishReason, truncated: !!r.truncated, provider: r.provider } : r.text
      }
    } catch (e) {
      if (e.name === "AbortError") throw e
      lastErr = e
      console.warn(`[llmRouter] ${p.name}/${model} stage=${stage} FAILED ${Date.now()-t0}ms: ${e.message.slice(0, 150)}`)
    }
  }
  throw new Error(`All providers failed. Last: ${lastErr?.message || "unknown"}`)
}

export function listProviders() { return providers.map(p => ({ name: p.name, models: p.models })) }
