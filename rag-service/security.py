"""Internal auth + rate limiting for RAG service.

- Shared-secret token check via X-Internal-Token header (FastAPI <-> Express gateway).
- Per-IP rate limits on heavy endpoints (plagiarism, report, catalog-card, ask).
- Defense in depth: iptables already blocks 8100-8103 from outside, but if a proxy
  rule misses or port is exposed in dev, this layer still guards resources.
"""

import os
from fastapi import Request, HTTPException
from slowapi import Limiter
from slowapi.util import get_remote_address

INTERNAL_TOKEN = os.getenv("RAG_INTERNAL_TOKEN", "").strip()
INTERNAL_AUTH_ENABLED = bool(INTERNAL_TOKEN)

# Allow localhost-only introspection endpoints (health) without token
_LOCALHOST_IPS = {"127.0.0.1", "::1", "localhost"}


def require_internal_token(request: Request):
    """Dependency: enforce X-Internal-Token for non-local callers.

    Skip check if:
      - INTERNAL_TOKEN not configured (backwards-compat in dev)
      - caller is localhost AND no token provided (embedder.py, scripts)
    """
    if not INTERNAL_AUTH_ENABLED:
        return
    supplied = request.headers.get("x-internal-token", "").strip()
    if supplied and supplied == INTERNAL_TOKEN:
        return
    client_ip = request.client.host if request.client else ""
    if client_ip in _LOCALHOST_IPS and not supplied:
        # Allow localhost callers without token (pm2 workers, internal scripts)
        return
    raise HTTPException(status_code=401, detail="Invalid or missing X-Internal-Token")


limiter = Limiter(key_func=get_remote_address, default_limits=[])
