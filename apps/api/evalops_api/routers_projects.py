from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .audit import log_audit_event
from .auth import get_current_user
from .db import get_db
from .dependencies import get_current_org
from .models import Org, Project, Environment, User

router = APIRouter(prefix="/v1", tags=["projects"])


class ProjectResponse(BaseModel):
    id: int
    org_id: int
    name: str
    key: str
    created_at: str

    class Config:
        from_attributes = True


class ProjectCreateRequest(BaseModel):
    name: str
    key: str


class ProjectUpdateRequest(BaseModel):
    name: str | None = None
    key: str | None = None


class EnvironmentResponse(BaseModel):
    id: int
    project_id: int
    name: str
    created_at: str

    class Config:
        from_attributes = True


class EnvironmentCreateRequest(BaseModel):
    name: str


@router.get("/projects", response_model=List[ProjectResponse])
def list_projects(
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List all projects in the current org."""
    projects = db.query(Project).filter(Project.org_id == org.id).all()
    return [
        ProjectResponse(
            id=p.id,
            org_id=p.org_id,
            name=p.name,
            key=p.key,
            created_at=p.created_at.isoformat(),
        )
        for p in projects
    ]


@router.post("/projects", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new project in the current org."""
    existing = db.query(Project).filter(Project.org_id == org.id, Project.key == payload.key).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project key already exists in this organization",
        )

    project = Project(org_id=org.id, name=payload.name, key=payload.key)
    db.add(project)
    db.commit()
    db.refresh(project)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="project",
        resource_id=project.id,
        metadata={"name": project.name, "key": project.key},
    )

    return ProjectResponse(
        id=project.id,
        org_id=project.org_id,
        name=project.name,
        key=project.key,
        created_at=project.created_at.isoformat(),
    )


@router.get("/projects/{project_id}", response_model=ProjectResponse)
def get_project(
    project_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """Get project details."""
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return ProjectResponse(
        id=project.id,
        org_id=project.org_id,
        name=project.name,
        key=project.key,
        created_at=project.created_at.isoformat(),
    )


@router.patch("/projects/{project_id}", response_model=ProjectResponse)
def update_project(
  project_id: int,
  payload: ProjectUpdateRequest,
  org: Org = Depends(get_current_org),
  current_user: User = Depends(get_current_user),
  db: Session = Depends(get_db),
):
    """Update project."""
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    if payload.name is not None:
        project.name = payload.name
    if payload.key is not None:
        existing = db.query(Project).filter(Project.org_id == org.id, Project.key == payload.key, Project.id != project_id).first()
        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Project key already exists")
        project.key = payload.key

    db.commit()
    db.refresh(project)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="update",
        resource_type="project",
        resource_id=project.id,
        metadata={"name": project.name, "key": project.key},
    )

    return ProjectResponse(
        id=project.id,
        org_id=project.org_id,
        name=project.name,
        key=project.key,
        created_at=project.created_at.isoformat(),
    )


@router.get("/projects/{project_id}/environments", response_model=List[EnvironmentResponse])
def list_environments(
  project_id: int,
  org: Org = Depends(get_current_org),
  db: Session = Depends(get_db),
):
    """List environments for a project."""
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    envs = db.query(Environment).filter(Environment.project_id == project.id).all()
    return [
        EnvironmentResponse(
            id=e.id,
            project_id=e.project_id,
            name=e.name,
            created_at=e.created_at.isoformat(),
        )
        for e in envs
    ]


@router.post("/projects/{project_id}/environments", response_model=EnvironmentResponse, status_code=status.HTTP_201_CREATED)
def create_environment(
  project_id: int,
  payload: EnvironmentCreateRequest,
  org: Org = Depends(get_current_org),
  current_user: User = Depends(get_current_user),
  db: Session = Depends(get_db),
):
    """Create an environment for a project."""
    project = db.query(Project).filter(Project.id == project_id, Project.org_id == org.id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    existing = db.query(Environment).filter(Environment.project_id == project.id, Environment.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Environment name already exists")

    env = Environment(project_id=project.id, name=payload.name)
    db.add(env)
    db.commit()
    db.refresh(env)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="environment",
        resource_id=env.id,
        metadata={"project_id": project.id, "name": env.name},
    )

    return EnvironmentResponse(
        id=env.id,
        project_id=env.project_id,
        name=env.name,
        created_at=env.created_at.isoformat(),
    )
