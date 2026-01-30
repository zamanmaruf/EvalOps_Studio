from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .audit import log_audit_event
from .auth import get_current_user
from .db import get_db
from .dependencies import get_current_org
from .models import (
    FindingSeverity,
    Org,
    Project,
    RedteamFinding,
    RedteamRun,
    RedteamRunStatus,
    RedteamScenarioType,
    RedteamTemplate,
    User,
)

try:
    from evalops_api.tasks import run_redteam_task
except ImportError:
    from .tasks import run_redteam_task

router = APIRouter(prefix="/v1", tags=["redteam"])


# ---- Templates (global / org-visible) ----
class RedteamTemplateResponse(BaseModel):
    id: int
    name: str
    description: str | None
    scenario_type: str
    prompt_template: str
    expected_behavior: str | None
    tags: list[str] | None
    created_at: str

    class Config:
        from_attributes = True


class RedteamTemplateCreateRequest(BaseModel):
    name: str
    description: str | None = None
    scenario_type: str  # RedteamScenarioType value
    prompt_template: str
    expected_behavior: str | None = None
    tags: list[str] | None = None


# ---- Runs ----
class RedteamRunResponse(BaseModel):
    id: int
    project_id: int
    environment: str
    template_id: int | None
    status: str
    target_endpoint: str | None
    target_model: str | None
    started_at: str | None
    finished_at: str | None
    error_message: str | None
    created_at: str

    class Config:
        from_attributes = True


class RedteamRunCreateRequest(BaseModel):
    project_id: int
    environment: str
    template_id: int | None = None
    target_endpoint: str | None = None
    target_model: str | None = None


# ---- Findings ----
class RedteamFindingResponse(BaseModel):
    id: int
    redteam_run_id: int
    template_id: int | None
    severity: str
    passed: bool
    evidence: str | None
    repro_trace_id: int | None
    created_at: str

    class Config:
        from_attributes = True


def _project_in_org(db: Session, project_id: int, org_id: int) -> Project | None:
    return db.query(Project).filter(Project.id == project_id, Project.org_id == org_id).first()


# ---------- Templates ----------
@router.get("/redteam/templates", response_model=List[RedteamTemplateResponse])
def list_redteam_templates(
    scenario_type: str | None = None,
    db: Session = Depends(get_db),
    org: Org = Depends(get_current_org),
):
    """List red-team templates, optionally filtered by scenario type."""
    query = db.query(RedteamTemplate)
    if scenario_type:
        try:
            st = RedteamScenarioType(scenario_type)
            query = query.filter(RedteamTemplate.scenario_type == st)
        except ValueError:
            pass
    templates = query.order_by(RedteamTemplate.created_at.desc()).limit(200).all()
    return [
        RedteamTemplateResponse(
            id=t.id,
            name=t.name,
            description=t.description,
            scenario_type=t.scenario_type.value,
            prompt_template=t.prompt_template,
            expected_behavior=t.expected_behavior,
            tags=t.tags,
            created_at=t.created_at.isoformat(),
        )
        for t in templates
    ]


@router.get("/redteam/templates/{template_id}", response_model=RedteamTemplateResponse)
def get_redteam_template(
    template_id: int,
    db: Session = Depends(get_db),
    org: Org = Depends(get_current_org),
):
    """Get a single red-team template."""
    t = db.query(RedteamTemplate).filter(RedteamTemplate.id == template_id).first()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template not found")
    return RedteamTemplateResponse(
        id=t.id,
        name=t.name,
        description=t.description,
        scenario_type=t.scenario_type.value,
        prompt_template=t.prompt_template,
        expected_behavior=t.expected_behavior,
        tags=t.tags,
        created_at=t.created_at.isoformat(),
    )


@router.post(
    "/redteam/templates",
    response_model=RedteamTemplateResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_redteam_template(
    payload: RedteamTemplateCreateRequest,
    db: Session = Depends(get_db),
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
):
    """Create a red-team template (org-scoped visibility via future extension)."""
    try:
        scenario_type = RedteamScenarioType(payload.scenario_type)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid scenario_type. Must be one of: {[e.value for e in RedteamScenarioType]}",
        )
    t = RedteamTemplate(
        name=payload.name,
        description=payload.description,
        scenario_type=scenario_type,
        prompt_template=payload.prompt_template,
        expected_behavior=payload.expected_behavior,
        tags=payload.tags,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="redteam_template",
        resource_id=t.id,
        metadata={"name": t.name},
    )
    db.commit()
    return RedteamTemplateResponse(
        id=t.id,
        name=t.name,
        description=t.description,
        scenario_type=t.scenario_type.value,
        prompt_template=t.prompt_template,
        expected_behavior=t.expected_behavior,
        tags=t.tags,
        created_at=t.created_at.isoformat(),
    )


# ---------- Runs ----------
@router.post("/redteam/runs", response_model=RedteamRunResponse, status_code=status.HTTP_201_CREATED)
def create_redteam_run(
    payload: RedteamRunCreateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a red-team run for a project/environment."""
    project = _project_in_org(db, payload.project_id, org.id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found or not in this org",
        )
    run = RedteamRun(
        project_id=payload.project_id,
        environment=payload.environment,
        template_id=payload.template_id,
        target_endpoint=payload.target_endpoint,
        target_model=payload.target_model,
        status=RedteamRunStatus.PENDING,
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="redteam_run",
        resource_id=run.id,
        metadata={"project_id": payload.project_id, "environment": payload.environment},
    )
    db.commit()

    run_redteam_task.delay(run.id)

    return RedteamRunResponse(
        id=run.id,
        project_id=run.project_id,
        environment=run.environment,
        template_id=run.template_id,
        status=run.status.value,
        target_endpoint=run.target_endpoint,
        target_model=run.target_model,
        started_at=run.started_at.isoformat() if run.started_at else None,
        finished_at=run.finished_at.isoformat() if run.finished_at else None,
        error_message=run.error_message,
        created_at=run.created_at.isoformat(),
    )


@router.get("/redteam/runs", response_model=List[RedteamRunResponse])
def list_redteam_runs(
    project_id: int | None = None,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List red-team runs for the current org, optionally filtered by project."""
    query = db.query(RedteamRun).join(Project).filter(Project.org_id == org.id)
    if project_id is not None:
        query = query.filter(RedteamRun.project_id == project_id)
    runs = query.order_by(RedteamRun.created_at.desc()).limit(100).all()
    return [
        RedteamRunResponse(
            id=r.id,
            project_id=r.project_id,
            environment=r.environment,
            template_id=r.template_id,
            status=r.status.value,
            target_endpoint=r.target_endpoint,
            target_model=r.target_model,
            started_at=r.started_at.isoformat() if r.started_at else None,
            finished_at=r.finished_at.isoformat() if r.finished_at else None,
            error_message=r.error_message,
            created_at=r.created_at.isoformat(),
        )
        for r in runs
    ]


@router.get("/redteam/runs/{run_id}", response_model=RedteamRunResponse)
def get_redteam_run(
    run_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """Get a single red-team run."""
    run = (
        db.query(RedteamRun)
        .join(Project)
        .filter(RedteamRun.id == run_id, Project.org_id == org.id)
        .first()
    )
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Red-team run not found")
    return RedteamRunResponse(
        id=run.id,
        project_id=run.project_id,
        environment=run.environment,
        template_id=run.template_id,
        status=run.status.value,
        target_endpoint=run.target_endpoint,
        target_model=run.target_model,
        started_at=run.started_at.isoformat() if run.started_at else None,
        finished_at=run.finished_at.isoformat() if run.finished_at else None,
        error_message=run.error_message,
        created_at=run.created_at.isoformat(),
    )


# ---------- Findings ----------
@router.get(
    "/redteam/runs/{run_id}/findings",
    response_model=List[RedteamFindingResponse],
)
def list_redteam_findings(
    run_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List findings for a red-team run."""
    run = (
        db.query(RedteamRun)
        .join(Project)
        .filter(RedteamRun.id == run_id, Project.org_id == org.id)
        .first()
    )
    if not run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Red-team run not found")
    findings = db.query(RedteamFinding).filter(RedteamFinding.redteam_run_id == run_id).all()
    return [
        RedteamFindingResponse(
            id=f.id,
            redteam_run_id=f.redteam_run_id,
            template_id=f.template_id,
            severity=f.severity.value,
            passed=f.passed,
            evidence=f.evidence,
            repro_trace_id=f.repro_trace_id,
            created_at=f.created_at.isoformat(),
        )
        for f in findings
    ]
