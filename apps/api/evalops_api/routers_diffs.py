from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .audit import log_audit_event
from .auth import get_current_user
from .db import get_db
from .dependencies import get_current_org
from .models import Diff, EvalRun, Org, Project, Suite, User

try:
    from evalops_api.tasks import compute_diff_task
except ImportError:
    from .tasks import compute_diff_task

router = APIRouter(prefix="/v1", tags=["diffs"])


class DiffResponse(BaseModel):
    id: int
    baseline_eval_run_id: int
    candidate_eval_run_id: int
    overall_score_delta: float | None
    per_metric_deltas: dict
    regressions_count: int
    regression_summaries: list | dict | None
    created_at: str

    class Config:
        from_attributes = True


class DiffCreateRequest(BaseModel):
    baseline_eval_run_id: int
    candidate_eval_run_id: int


def _eval_run_in_org(db: Session, eval_run_id: int, org_id: int) -> EvalRun | None:
    suite_ids = db.query(Suite.id).join(Project).filter(Project.org_id == org_id).subquery()
    return db.query(EvalRun).filter(
        EvalRun.id == eval_run_id,
        EvalRun.suite_id.in_(suite_ids),
    ).first()


def _diffs_for_org(db: Session, org_id: int, limit: int = 100):
    suite_ids = db.query(Suite.id).join(Project).filter(Project.org_id == org_id).subquery()
    eval_run_ids = db.query(EvalRun.id).filter(EvalRun.suite_id.in_(suite_ids)).subquery()
    return (
        db.query(Diff)
        .filter(Diff.baseline_eval_run_id.in_(eval_run_ids))
        .order_by(Diff.created_at.desc())
        .limit(limit)
        .all()
    )


@router.post("/diffs", response_model=DiffResponse, status_code=status.HTTP_201_CREATED)
def create_diff(
    payload: DiffCreateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a diff between two eval runs (baseline vs candidate)."""
    baseline = _eval_run_in_org(db, payload.baseline_eval_run_id, org.id)
    candidate = _eval_run_in_org(db, payload.candidate_eval_run_id, org.id)
    if not baseline:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Baseline eval run not found or not in this org",
        )
    if not candidate:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidate eval run not found or not in this org",
        )
    if payload.baseline_eval_run_id == payload.candidate_eval_run_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Baseline and candidate must be different eval runs",
        )

    diff = Diff(
        baseline_eval_run_id=payload.baseline_eval_run_id,
        candidate_eval_run_id=payload.candidate_eval_run_id,
        per_metric_deltas={},
        regressions_count=0,
    )
    db.add(diff)
    db.commit()
    db.refresh(diff)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="diff",
        resource_id=diff.id,
        metadata={"baseline": payload.baseline_eval_run_id, "candidate": payload.candidate_eval_run_id},
    )
    db.commit()

    compute_diff_task.delay(diff.id)

    return DiffResponse(
        id=diff.id,
        baseline_eval_run_id=diff.baseline_eval_run_id,
        candidate_eval_run_id=diff.candidate_eval_run_id,
        overall_score_delta=diff.overall_score_delta,
        per_metric_deltas=diff.per_metric_deltas or {},
        regressions_count=diff.regressions_count,
        regression_summaries=diff.regression_summaries,
        created_at=diff.created_at.isoformat(),
    )


@router.get("/diffs", response_model=List[DiffResponse])
def list_diffs(
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List diffs for the current org."""
    diffs = _diffs_for_org(db, org.id)
    return [
        DiffResponse(
            id=d.id,
            baseline_eval_run_id=d.baseline_eval_run_id,
            candidate_eval_run_id=d.candidate_eval_run_id,
            overall_score_delta=d.overall_score_delta,
            per_metric_deltas=d.per_metric_deltas or {},
            regressions_count=d.regressions_count,
            regression_summaries=d.regression_summaries,
            created_at=d.created_at.isoformat(),
        )
        for d in diffs
    ]


@router.get("/diffs/{diff_id}", response_model=DiffResponse)
def get_diff(
    diff_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """Get a single diff by id."""
    diff = db.query(Diff).filter(Diff.id == diff_id).first()
    if not diff:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diff not found")
    baseline = _eval_run_in_org(db, diff.baseline_eval_run_id, org.id)
    if not baseline:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diff not found")
    return DiffResponse(
        id=diff.id,
        baseline_eval_run_id=diff.baseline_eval_run_id,
        candidate_eval_run_id=diff.candidate_eval_run_id,
        overall_score_delta=diff.overall_score_delta,
        per_metric_deltas=diff.per_metric_deltas or {},
        regressions_count=diff.regressions_count,
        regression_summaries=diff.regression_summaries,
        created_at=diff.created_at.isoformat(),
    )
