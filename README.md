<p align="center">
  <img src="public/citex-logo.png" alt="CiteX" width="360" />
</p>

<p align="center">
  <b>Сервис цитирования и поиска научных работ · Iqtibos va ilmiy qidiruv xizmati</b><br/>
  AI-powered scientific research assistant for Uzbekistan
</p>

---

CiteX is a retrieval-augmented (RAG) research platform over a corpus of **600,000+ original
journal articles**. It pairs multilingual semantic + keyword search with a citation-grounded
AI assistant, so every answer is backed by real sources that link to the original publisher.
The interface is fully trilingual — **Русский · Oʻzbekcha · English**.

## Features

- **Grounded Q&A** — the assistant answers strictly from retrieved sources, with inline
  citations; claims not supported by evidence are filtered out.
- **Hybrid retrieval** — dense multilingual embeddings + BM25 sparse, fused and re-ranked.
- **Source-first citations** — every reference links to the original publisher / repository,
  preserving copyright.
- **Bibliography tools** — export reference lists to BibTeX, RIS, Word and 10+ citation styles.
- **Trilingual UI** with automatic language detection.
- **Subscriptions & payments** — local (Payme, Click) and international gateways.
- **Auth** — email, Google and Apple sign-in.

## Tech stack

| Layer        | Stack                                                               |
|--------------|---------------------------------------------------------------------|
| Frontend     | React + Vite, trilingual i18n                                        |
| API server   | Node.js (Express), Sequelize / MySQL                                 |
| RAG service  | Python (FastAPI), Qdrant vector DB, multilingual-e5 embeddings, BM25 |
| LLM          | Provider-agnostic with a configurable fallback chain                |

## Repository layout

```
src/           React frontend (pages, components, i18n)
public/        static assets
server/        Node API — routes, models, middleware, services
rag-service/   Python RAG microservice — retrieval, ranking, generation
```

All configuration and secrets are supplied via environment variables (`.env.example`
templates are included). No credentials are committed to this repository.

---

<p align="center">© CiteX — <a href="https://citex.uz">citex.uz</a>. All rights reserved.</p>
