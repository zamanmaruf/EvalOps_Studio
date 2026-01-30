from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .db import get_db
from .dependencies import RoleRequirement, require_org_role
from .models import ApiKey, Org, Project
from .security import (
    generate_api_key_secret,
    hash_api_key_secret,
    scopes_from_string,
    scopes_to_string,
)


router = APIRouter(prefix="/v1", tags=["api-keys"])


class ApiKeyCreateRequest(BaseModel):
    name: str
    project_id: int
    environment: str
    scopes: List[str]


class ApiKeyResponse(BaseModel):
    id: int
    name: str
    project_id: int
    environment: str
    scopes: List[str]
    created_at: str

    class Config:
        from_attributes = True


class ApiKeyWithSecretResponse(ApiKeyResponse):
    secret: str


@router.get(
    "/projects/{project_id}/api-keys", response_model=List[ApiKeyResponse]
)
def list_api_keys(
    project_id: int,
    org: Org = Depends(require_org_role(RoleRequirement.ADMIN)),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    keys = db.query(ApiKey).filter(ApiKey.project_id == project.id).all()
    result: List[ApiKeyResponse] = []
    for k in keys:
        result.append(
            ApiKeyResponse(
                id=k.id,
                name=k.name,
                project_id=k.project_id,
                environment=k.environment,
                scopes=scopes_from_string(k.scopes),
                created_at=k.created_at.isoformat(),
            )
        )
    return result


@router.post(
    "/projects/{project_id}/api-keys",
    response_model=ApiKeyWithSecretResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_api_key(
    project_id: int,
    payload: ApiKeyCreateRequest,
    org: Org = Depends(require_org_role(RoleRequirement.ADMIN)),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    secret = generate_api_key_secret()
    hashed = hash_api_key_secret(secret)

    api_key = ApiKey(
        project_id=project.id,
        name=payload.name,
        environment=payload.environment,
        scopes=scopes_to_string(payload.scopes),
        hashed_secret=hashed,
    )
    db.add(api_key)
    db.commit()
    db.refresh(api_key)

    return ApiKeyWithSecretResponse(
        id=api_key.id,
        name=api_key.name,
        project_id=api_key.project_id,
        environment=api_key.environment,
        scopes=scopes_from_string(api_key.scopes),
        created_at=api_key.created_at.isoformat(),
        secret=secret,
    )


@router.delete("/api-keys/{api_key_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_api_key(
    api_key_id: int,
    org: Org = Depends(require_org_role(RoleRequirement.ADMIN)),
    db: Session = Depends(get_db),
):
    api_key = (
        db.query(ApiKey)
        .join(Project, Project.id == ApiKey.project_id)
        .filter(ApiKey.id == api_key_id, Project.org_id == org.id)
        .first()
    )
    if not api_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API key not found")
    db.delete(api_key)
    db.commit()
    return

