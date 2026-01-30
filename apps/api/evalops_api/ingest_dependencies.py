from typing import List, Optional

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from .db import get_db
from .models import ApiKey, Project
from .security import hash_api_key_secret, scopes_from_string


class IngestAuthContext:
    def __init__(self, api_key: ApiKey, project: Project, scopes: List[str]) -> None:
        self.api_key = api_key
        self.project = project
        self.scopes = scopes

    def require_scope(self, scope: str) -> None:
        if scope not in self.scopes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"API key missing required scope: {scope}",
            )


def get_ingest_auth_context(
    authorization: Optional[str] = Header(default=None),
    x_evalops_key: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> IngestAuthContext:
    raw_secret: Optional[str] = None
    if authorization and authorization.lower().startswith("bearer "):
        raw_secret = authorization.split(" ", 1)[1].strip()
    elif x_evalops_key:
        raw_secret = x_evalops_key.strip()

    if not raw_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing API key",
        )

    hashed = hash_api_key_secret(raw_secret)
    api_key = db.query(ApiKey).filter(ApiKey.hashed_secret == hashed, ApiKey.is_active.is_(True)).first()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key",
        )

    project = db.query(Project).filter(Project.id == api_key.project_id).first()
    if not project:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API key project not found",
        )

    scopes = scopes_from_string(api_key.scopes)
    return IngestAuthContext(api_key=api_key, project=project, scopes=scopes)

