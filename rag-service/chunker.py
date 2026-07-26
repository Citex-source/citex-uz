"""Split article text into overlapping chunks for embedding."""

from config import CHUNK_SIZE, CHUNK_OVERLAP


def chunk_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Split text into chunks of ~chunk_size words with overlap."""
    if not text or not text.strip():
        return []

    words = text.split()
    if len(words) <= chunk_size:
        return [text.strip()]

    chunks = []
    start = 0
    while start < len(words):
        end = start + chunk_size
        chunk = " ".join(words[start:end])
        chunks.append(chunk)
        start = end - overlap
        if end >= len(words):
            break

    return chunks


def article_to_chunks(article: dict) -> list[dict]:
    """Convert article dict to list of chunks with metadata.

    Each chunk = {text, article_id, title, journal, authors, section, doi}
    """
    article_id = article.get("id")
    title = article.get("title", "")
    journal = article.get("journal_name", "")
    authors = article.get("authors", "")
    doi = article.get("doi", "")

    chunks = []

    # Title + abstract as first chunk(s)
    abstract = article.get("abstract", "")
    if abstract:
        header = f"{title}. {abstract}"
        for i, chunk in enumerate(chunk_text(header)):
            chunks.append({
                "text": chunk,
                "article_id": article_id,
                "title": title,
                "journal": journal,
                "authors": authors,
                "section": "abstract",
                "doi": doi,
                "chunk_index": i,
            })

    # Content sections
    content_sections = article.get("content", [])
    for section in content_sections:
        heading = section.get("heading", "")
        text = section.get("text", "")
        if not text:
            continue
        full = f"{heading}. {text}" if heading else text
        for i, chunk in enumerate(chunk_text(full)):
            chunks.append({
                "text": chunk,
                "article_id": article_id,
                "title": title,
                "journal": journal,
                "authors": authors,
                "section": heading or "content",
                "doi": doi,
                "chunk_index": i,
            })

    # If no chunks at all, use title
    if not chunks and title:
        chunks.append({
            "text": title,
            "article_id": article_id,
            "title": title,
            "journal": journal,
            "authors": authors,
            "section": "title",
            "doi": doi,
            "chunk_index": 0,
        })

    return chunks
