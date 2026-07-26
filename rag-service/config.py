import os
from dotenv import load_dotenv

load_dotenv()

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_NAME = os.getenv("DB_NAME", "inlibrary")
DB_USER = os.getenv("DB_USER", "inlibrary")
DB_PASS = os.getenv("DB_PASS", "")

QDRANT_HOST = os.getenv("QDRANT_HOST", "localhost")
QDRANT_PORT = int(os.getenv("QDRANT_PORT", "6333"))

def _resolve_qdrant_key():
    k = os.getenv("QDRANT_API_KEY", "").strip()
    if k: return k
    try:
        with open("/root/.qdrant_key") as f: return f.read().strip() or None
    except FileNotFoundError: return None

QDRANT_API_KEY = _resolve_qdrant_key()

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
ANTHROPIC_BASE_URL = os.getenv("ANTHROPIC_BASE_URL", "https://api.anthropic.com")
ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-haiku-4.5")

# LLM fallback chain (OpenRouter primary -> Gemini). Keep more than one
# provider so Q&A does not fail if a single gateway is unavailable.
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_BASE_URL = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL", "anthropic/claude-3.5-haiku")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "intfloat/multilingual-e5-small")

COLLECTION_NAME = "inlibrary_articles"
CHUNK_SIZE = 400  # tokens approx
CHUNK_OVERLAP = 50
TOP_K = 10
