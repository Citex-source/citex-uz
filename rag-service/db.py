"""MySQL connector — reads articles from InLibrary database."""

import mysql.connector
from config import DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS


def get_connection():
    return mysql.connector.connect(
        host=DB_HOST,
        port=DB_PORT,
        database=DB_NAME,
        user=DB_USER,
        password=DB_PASS,
    )


def fetch_articles(offset: int = 0, limit: int = 100, approved_only: bool = True) -> list[dict]:
    """Fetch articles with their content for indexing.

    approved_only=True (default) prevents corpus poisoning: user submissions sit
    in 'pending' / 'preprint' until admin approval; indexing them into the main
    collection would let a malicious author seed matches against future users.
    Set to False ONLY for internal re-index tasks that have a separate target
    collection (e.g. quarantine).
    """
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)

    if approved_only:
        cursor.execute(
            "SELECT id, title, abstract, doi, volume, journalId FROM articles "
            "WHERE status = 'approved' ORDER BY id LIMIT %s OFFSET %s",
            (limit, offset),
        )
    else:
        cursor.execute(
            "SELECT id, title, abstract, doi, volume, journalId FROM articles "
            "ORDER BY id LIMIT %s OFFSET %s",
            (limit, offset),
        )
    articles = cursor.fetchall()

    for article in articles:
        aid = article["id"]

        # Authors
        cursor.execute(
            "SELECT name FROM article_authors WHERE articleId = %s", (aid,)
        )
        authors = cursor.fetchall()
        article["authors"] = ", ".join(a["name"] for a in authors)

        # Content sections
        cursor.execute(
            "SELECT heading, text FROM article_content WHERE articleId = %s ORDER BY sortOrder",
            (aid,),
        )
        article["content"] = cursor.fetchall()

        # Journal name
        if article.get("journalId"):
            cursor.execute(
                "SELECT name FROM journals WHERE id = %s", (article["journalId"],)
            )
            j = cursor.fetchone()
            article["journal_name"] = j["name"] if j else ""
        else:
            article["journal_name"] = ""

    cursor.close()
    conn.close()
    return articles


UZ_SOURCE_JOURNAL_IDS = {587, 588, 589, 590, 591, 592, 593, 594, 595, 596,
                          612, 613, 614, 615}


def fetch_articles_meta(article_ids: list[int]) -> dict[int, dict]:
    """Bulk-load metadata for enrichment. Returns {article_id: {year, abstract, ...}}.

    Used by bibliography pipeline to attach year/abstract/doi/volume/pages
    to Qdrant search results (Qdrant payload is missing these fields).
    """
    if not article_ids:
        return {}
    ids = [int(a) for a in article_ids if a is not None and str(a).isdigit()]
    if not ids:
        return {}
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    placeholders = ",".join(["%s"] * len(ids))
    cur.execute(
        f"""SELECT id, journalId, journalName, doi, volume, pages,
                   YEAR(publishedAt) AS year, publicationType, abstract,
                   issn, slug
            FROM articles WHERE id IN ({placeholders})""",
        ids,
    )
    rows = cur.fetchall()
    # Authors (batch by articleId IN)
    aid_to_authors = {}
    cur.execute(
        f"""SELECT articleId, name FROM article_authors
            WHERE articleId IN ({placeholders}) ORDER BY articleId, id""",
        ids,
    )
    for r in cur.fetchall():
        aid_to_authors.setdefault(r["articleId"], []).append(r["name"])
    cur.close()
    conn.close()

    out = {}
    for r in rows:
        aid = r["id"]
        out[aid] = {
            "year": r.get("year"),
            "abstract": (r.get("abstract") or "").strip() or None,
            "doi": (r.get("doi") or "").strip() or None,
            "volume": (r.get("volume") or "").strip() or None,
            "pages": (r.get("pages") or "").strip() or None,
            "journal_id": r.get("journalId"),
            "journal_name": r.get("journalName") or "",
            "publication_type": r.get("publicationType"),
            "issn": (r.get("issn") or "").strip() or None,
            "slug": r.get("slug"),
            "authors_list": aid_to_authors.get(aid, []),
            "is_uz_source": r.get("journalId") in UZ_SOURCE_JOURNAL_IDS,
        }
    return out


def count_articles() -> int:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) FROM articles")
    count = cursor.fetchone()[0]
    cursor.close()
    conn.close()
    return count
