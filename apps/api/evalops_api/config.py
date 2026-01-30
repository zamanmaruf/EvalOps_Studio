from __future__ import annotations

import os
from typing import List

from pydantic import BaseModel


def _default_database_url() -> str:
    if os.getenv("DATABASE_URL"):
        return os.getenv("DATABASE_URL", "")
    h = os.getenv("POSTGRES_HOST", "postgres")
    u = os.getenv("POSTGRES_USER", "evalops")
    p = os.getenv("POSTGRES_PASSWORD", "evalops_password")
    d = os.getenv("POSTGRES_DB", "evalops")
    return f"postgresql+psycopg2://{u}:{p}@{h}:5432/{d}"


def _cors_origins() -> List[str]:
    raw = os.getenv("CORS_ORIGINS", "*").strip()
    if raw == "*" or not raw:
        return ["*"]
    return [x.strip() for x in raw.split(",") if x.strip()]


class Settings(BaseModel):
    database_url: str = ""
    jwt_secret: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expires_min: int = 15
    refresh_token_expires_days: int = 7
    env: str = "development"
    cors_origins: List[str] = ["*"]
    redis_url: str = "redis://redis:6379/0"
    rate_limit_auth_per_min: int = 60
    rate_limit_ingest_per_min: int = 300

    @classmethod
    def from_env(cls) -> Settings:
        db_url = _default_database_url() or (
            "postgresql+psycopg2://evalops:evalops_password@postgres:5432/evalops"
        )
        return cls(
            database_url=db_url,
            jwt_secret=os.getenv("API_JWT_SECRET", "change_me_in_prod"),
            jwt_algorithm=os.getenv("API_JWT_ALGO", "HS256"),
            access_token_expires_min=int(
                os.getenv("API_ACCESS_TOKEN_EXPIRES_MIN", "15")
            ),
            refresh_token_expires_days=int(
                os.getenv("API_REFRESH_TOKEN_EXPIRES_DAYS", "7")
            ),
            env=os.getenv("ENV", "development"),
            cors_origins=_cors_origins(),
            redis_url=os.getenv("REDIS_URL", "redis://redis:6379/0"),
            rate_limit_auth_per_min=int(
                os.getenv("RATE_LIMIT_AUTH_PER_MIN", "60")
            ),
            rate_limit_ingest_per_min=int(
                os.getenv("RATE_LIMIT_INGEST_PER_MIN", "300")
            ),
        )


def get_settings() -> Settings:
    return Settings.from_env()


def validate_production_secrets(settings: Settings) -> None:
    """Fail fast if ENV=production but API_JWT_SECRET is default. Call at startup."""
    if settings.env != "production":
        return
    default_secret = "change_me_in_prod"
    if not settings.jwt_secret or settings.jwt_secret == default_secret:
        raise RuntimeError(
            "ENV=production requires API_JWT_SECRET to be set and not the default "
            "(change_me_in_prod). Set a strong secret in .env or environment."
        )

