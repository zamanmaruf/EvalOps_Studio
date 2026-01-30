import hashlib
import secrets
from typing import Iterable


def generate_api_key_secret() -> str:
    """Generate a new API key secret string."""
    token = secrets.token_urlsafe(32)
    return f"evalops_apk_{token}"


def hash_api_key_secret(secret: str) -> str:
    """Hash an API key secret using a stable, fast hash (SHA-256)."""
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def scopes_to_string(scopes: Iterable[str]) -> str:
    return ",".join(sorted(set(scopes)))


def scopes_from_string(scopes: str) -> list[str]:
    if not scopes:
        return []
    return [s for s in scopes.split(",") if s]

