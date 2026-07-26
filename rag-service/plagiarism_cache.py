"""Cache for plagiarism check results keyed by PDF sha256.

Why: a user checks a PDF in /plagiarism, then submits the same PDF via /submit-article,
and we were re-running the whole pipeline (extract → chunk → embed → qdrant × 2).
That's 10-30s of wasted work per duplicate. Keyed by sha256 + model version + threshold,
results stay valid as long as the corpus hasn't changed materially. TTL 30d is the
safety net for corpus drift.
"""

import json
import hashlib
from typing import Optional
from db import get_connection

CACHE_TTL_DAYS = 30
MODEL_VERSION = "e5-small-v1"  # bump when embedder model or pipeline changes


def init_table():
    """Idempotent: create cache table if missing. Called once at lifespan startup."""
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS plagiarism_cache (
            cache_key VARCHAR(128) PRIMARY KEY,
            file_sha256 CHAR(64) NOT NULL,
            model_version VARCHAR(32) NOT NULL,
            threshold DECIMAL(4,3) NOT NULL,
            result_json MEDIUMTEXT NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_hit_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            hit_count INT NOT NULL DEFAULT 1,
            INDEX idx_created (created_at),
            INDEX idx_sha (file_sha256)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """)
    conn.commit()
    cur.close()
    conn.close()


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _cache_key(sha: str, threshold: float) -> str:
    return f"{sha}:{MODEL_VERSION}:{threshold:.3f}"


def get_cached_result(file_sha: str, threshold: float) -> Optional[dict]:
    """Return cached result dict or None. Increments hit_count on hit."""
    key = _cache_key(file_sha, threshold)
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    try:
        cur.execute(
            """SELECT result_json FROM plagiarism_cache
               WHERE cache_key = %s
                 AND created_at > DATE_SUB(NOW(), INTERVAL %s DAY)""",
            (key, CACHE_TTL_DAYS),
        )
        row = cur.fetchone()
        if not row:
            return None
        cur.execute(
            "UPDATE plagiarism_cache SET last_hit_at = NOW(), hit_count = hit_count + 1 WHERE cache_key = %s",
            (key,),
        )
        conn.commit()
        try:
            return json.loads(row["result_json"])
        except (json.JSONDecodeError, TypeError):
            return None
    finally:
        cur.close()
        conn.close()


def store_cached_result(file_sha: str, threshold: float, result: dict) -> None:
    """Upsert result into cache. Silently on failure — cache miss is never fatal."""
    key = _cache_key(file_sha, threshold)
    try:
        blob = json.dumps(result, ensure_ascii=False)
    except (TypeError, ValueError):
        return
    if len(blob) > 15 * 1024 * 1024:  # MEDIUMTEXT cap ~16MB, stay conservative
        return

    conn = get_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            """INSERT INTO plagiarism_cache
               (cache_key, file_sha256, model_version, threshold, result_json)
               VALUES (%s, %s, %s, %s, %s)
               ON DUPLICATE KEY UPDATE
                 result_json = VALUES(result_json),
                 last_hit_at = NOW(),
                 hit_count = hit_count + 1""",
            (key, file_sha, MODEL_VERSION, threshold, blob),
        )
        conn.commit()
    except Exception as e:
        print(f"[plagiarism_cache] store failed: {e}")
    finally:
        cur.close()
        conn.close()
