"""Readiness checks for Postgres, Redis, and MinIO."""

from __future__ import annotations

from typing import Dict

import redis
from sqlalchemy import text

from .config import get_settings
from .db import engine
from . import storage


def check_readiness() -> tuple[bool, Dict[str, str]]:
    """Run readiness checks. Returns (all_ok, {"postgres": "ok"|"fail", ...})."""
    results: Dict[str, str] = {}

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        results["postgres"] = "ok"
    except Exception:
        results["postgres"] = "fail"

    try:
        r = redis.from_url(get_settings().redis_url)
        r.ping()
        results["redis"] = "ok"
    except Exception:
        results["redis"] = "fail"

    try:
        client = storage._client()
        client.bucket_exists(storage.TRACES_BUCKET)
        results["minio"] = "ok"
    except Exception:
        results["minio"] = "fail"

    all_ok = all(v == "ok" for v in results.values())
    return all_ok, results
