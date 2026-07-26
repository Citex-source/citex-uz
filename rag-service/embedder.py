"""Embedding model — runs locally on CPU, no API needed."""

from sentence_transformers import SentenceTransformer
from config import EMBEDDING_MODEL

_model = None
_is_e5 = 'e5' in EMBEDDING_MODEL.lower()


def get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        print(f"Loading embedding model: {EMBEDDING_MODEL}...")
        _model = SentenceTransformer(EMBEDDING_MODEL)
        print(f"Model loaded. Dimension: {_model.get_sentence_embedding_dimension()}")
        if _is_e5:
            print("E5 model detected — using query:/passage: prefixes")
    return _model


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Embed document passages."""
    model = get_model()
    # E5 models need "passage: " prefix for documents
    if _is_e5:
        texts = [f"passage: {t}" for t in texts]
    embeddings = model.encode(texts, show_progress_bar=False, normalize_embeddings=True)
    return embeddings.tolist()


def embed_query(text: str) -> list[float]:
    """Embed a search query."""
    model = get_model()
    # E5 models need "query: " prefix for queries
    if _is_e5:
        text = f"query: {text}"
    embeddings = model.encode([text], show_progress_bar=False, normalize_embeddings=True)
    return embeddings[0].tolist()


def get_dimension() -> int:
    return get_model().get_sentence_embedding_dimension()
