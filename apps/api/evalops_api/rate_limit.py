"""Redis-backed fixed-window rate limiting for auth and ingest."""

from __future__ import annotations

import logging
import redis
from fastapi import Depends, HTTPException, Request, status

from .config import get_settings
from .ingest_dependencies import IngestAuthContext, get_ingest_auth_context

logger = logging.getLogger(__name__)

WINDOW_SEC = 60


def _redis_client():
    return redis.from_url(get_settings().redis_url)


def _identity_from_request(request: Request) -> str:
    client = request.client
    if client:
        return client.host or "unknown"
    return "unknown"


def _check_limit(scope: str, identity: str, limit_per_min: int) -> None:
    """Raise HTTP 429 if over limit. Fail-open on Redis errors."""
    if limit_per_min <= 0:
        return
    key = f"rl:{scope}:{identity}"
    try:
        r = _redis_client()
        n = r.incr(key)
        if n == 1:
            r.expire(key, WINDOW_SEC)
        if n > limit_per_min:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded",
            )
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("rate_limit Redis unavailable, failing open: %s", e)
        return


def rate_limit_auth(request: Request) -> None:
    """Dependency: rate limit auth (login/register) by IP."""
    s = get_settings()
    _check_limit("auth", _identity_from_request(request), s.rate_limit_auth_per_min)


def rate_limit_ingest(
    request: Request,
    auth_ctx: IngestAuthContext = Depends(get_ingest_auth_context),
) -> None:
    """Dependency: rate limit ingest by API key id."""
    s = get_settings()
    identity = f"apikey:{auth_ctx.api_key.id}"
    _check_limit("ingest", identity, s.rate_limit_ingest_per_min)
