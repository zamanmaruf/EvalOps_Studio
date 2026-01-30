from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .audit import log_audit_event
from .auth import get_current_user
from .db import get_db
from .dependencies import get_current_org
from .models import Org, Project, Replay, ReplayStatus, Trace, User

try:
    from evalops_api.tasks import execute_replay_task
except ImportError:
    from .tasks import execute_replay_task

router = APIRouter(prefix="/v1", tags=["replays"])


class ReplayResponse(BaseModel):
    id: int
    project_id: int
    source_trace_id: int
    target_endpoint: str | None
    new_config: dict
    status: str
    replayed_trace_id: int | None
    metric_deltas: dict | None
    error_message: str | None
    started_at: str | None
    finished_at: str | None
    created_at: str

    class Config:
        from_attributes = True


class ReplayCreateRequest(BaseModel):
    project_id: int
    source_trace_id: int
    target_endpoint: str | None = None
    new_config: dict


def _project_in_org(db: Session, project_id: int, org_id: int) -> Project | None:
    return db.query(Project).filter(Project.id == project_id, Project.org_id == org_id).first()


def _replays_for_org(db: Session, org_id: int, project_id: int | None = None, limit: int = 100):
    query = db.query(Replay).join(Project).filter(Project.org_id == org_id)
    if project_id is not None:
        query = query.filter(Replay.project_id == project_id)
    return query.order_by(Replay.created_at.desc()).limit(limit).all()


def _to_response(r: Replay) -> ReplayResponse:
    return ReplayResponse(
        id=r.id,
        project_id=r.project_id,
        source_trace_id=r.source_trace_id,
        target_endpoint=r.target_endpoint,
        new_config=r.new_config or {},
        status=r.status.value,
        replayed_trace_id=r.replayed_trace_id,
        metric_deltas=r.metric_deltas,
        error_message=r.error_message,
        started_at=r.started_at.isoformat() if r.started_at else None,
        finished_at=r.finished_at.isoformat() if r.finished_at else None,
        created_at=r.created_at.isoformat(),
    )


@router.post("/replays", response_model=ReplayResponse, status_code=status.HTTP_201_CREATED)
def create_replay(
    payload: ReplayCreateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a replay job for a trace with new config."""
    project = _project_in_org(db, payload.project_id, org.id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found or not in this org",
        )
    trace = (
        db.query(Trace)
        .filter(Trace.id == payload.source_trace_id, Trace.project_id == payload.project_id)
        .first()
    )
    if not trace:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source trace not found in project",
        )

    replay = Replay(
        project_id=payload.project_id,
        source_trace_id=payload.source_trace_id,
        target_endpoint=payload.target_endpoint,
        new_config=payload.new_config,
        status=ReplayStatus.PENDING,
    )
    db.add(replay)
    db.commit()
    db.refresh(replay)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="replay",
        resource_id=replay.id,
        metadata={"project_id": payload.project_id, "source_trace_id": payload.source_trace_id},
    )
    db.commit()

    execute_replay_task.delay(replay.id)

    return _to_response(replay)


@router.get("/replays", response_model=List[ReplayResponse])
def list_replays(
    project_id: int | None = None,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List replays for the current org, optionally filtered by project."""
    replays = _replays_for_org(db, org.id, project_id=project_id)
    return [_to_response(r) for r in replays]


@router.get("/replays/{replay_id}", response_model=ReplayResponse)
def get_replay(
    replay_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """Get a single replay by id."""
    replay = (
        db.query(Replay)
        .join(Project)
        .filter(Replay.id == replay_id, Project.org_id == org.id)
        .first()
    )
    if not replay:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Replay not found")
    return _to_response(replay)
