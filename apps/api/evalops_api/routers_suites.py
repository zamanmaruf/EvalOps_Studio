from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .db import get_db
from .dependencies import get_current_org
from .models import Org, Project, Suite

router = APIRouter(prefix="/v1", tags=["suites"])


class SuiteResponse(BaseModel):
    id: int
    project_id: int
    name: str
    description: str | None
    config: dict
    created_at: str

    class Config:
        from_attributes = True


class SuiteCreateRequest(BaseModel):
    name: str
    project_id: int
    description: str | None = None
    config: dict  # { "dataset_version_ids": [...], "metrics": [...] }


class SuiteUpdateRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    config: dict | None = None


@router.get("/suites", response_model=List[SuiteResponse])
def list_suites(
    project_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    suites = db.query(Suite).filter(Suite.project_id == project.id).all()
    return [
        SuiteResponse(
            id=s.id,
            project_id=s.project_id,
            name=s.name,
            description=s.description,
            config=s.config,
            created_at=s.created_at.isoformat(),
        )
        for s in suites
    ]


@router.post("/suites", response_model=SuiteResponse, status_code=status.HTTP_201_CREATED)
def create_suite(
    payload: SuiteCreateRequest,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    suite = Suite(
        project_id=project.id,
        name=payload.name,
        description=payload.description,
        config=payload.config,
    )
    db.add(suite)
    db.commit()
    db.refresh(suite)
    return SuiteResponse(
        id=suite.id,
        project_id=suite.project_id,
        name=suite.name,
        description=suite.description,
        config=suite.config,
        created_at=suite.created_at.isoformat(),
    )


@router.get("/suites/{suite_id}", response_model=SuiteResponse)
def get_suite(
    suite_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    suite = db.query(Suite).join(Project).filter(Suite.id == suite_id, Project.org_id == org.id).first()
    if not suite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suite not found")
    return SuiteResponse(
        id=suite.id,
        project_id=suite.project_id,
        name=suite.name,
        description=suite.description,
        config=suite.config,
        created_at=suite.created_at.isoformat(),
    )


@router.patch("/suites/{suite_id}", response_model=SuiteResponse)
def update_suite(
    suite_id: int,
    payload: SuiteUpdateRequest,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    suite = db.query(Suite).join(Project).filter(Suite.id == suite_id, Project.org_id == org.id).first()
    if not suite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suite not found")
    if payload.name is not None:
        suite.name = payload.name
    if payload.description is not None:
        suite.description = payload.description
    if payload.config is not None:
        suite.config = payload.config
    db.commit()
    db.refresh(suite)
    return SuiteResponse(
        id=suite.id,
        project_id=suite.project_id,
        name=suite.name,
        description=suite.description,
        config=suite.config,
        created_at=suite.created_at.isoformat(),
    )
