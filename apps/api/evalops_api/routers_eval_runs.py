from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .db import get_db
from .dependencies import get_current_org
from .models import EvalRun, EvalRunStatus, EvalRunTarget, Org, Project, Suite

# Import task - handle both absolute and relative imports.
try:
    from evalops_api.tasks import run_eval_task
except ImportError:
    from .tasks import run_eval_task

router = APIRouter(prefix="/v1", tags=["eval-runs"])


class EvalRunResponse(BaseModel):
    id: int
    suite_id: int
    target: str
    status: str
    summary_metrics: dict | None
    started_at: str | None
    finished_at: str | None
    error_message: str | None

    class Config:
        from_attributes = True


class EvalRunCreateRequest(BaseModel):
    suite_id: int
    target: str  # "baseline" or "candidate"


class EvalResultResponse(BaseModel):
    id: int
    item_id: str | None
    trace_id: int | None
    metric_scores: dict
    overall_score: float | None
    failure_categories: List[str] | None
    notes: str | None


@router.post("/suites/{suite_id}/runs", response_model=EvalRunResponse, status_code=status.HTTP_201_CREATED)
def create_eval_run(
    suite_id: int,
    payload: EvalRunCreateRequest,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    suite = db.query(Suite).join(Project).filter(Suite.id == suite_id, Project.org_id == org.id).first()
    if not suite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suite not found")

    target = EvalRunTarget(payload.target)
    eval_run = EvalRun(suite_id=suite.id, target=target, status=EvalRunStatus.PENDING)
    db.add(eval_run)
    db.commit()
    db.refresh(eval_run)

    # Enqueue Celery task.
    run_eval_task.delay(eval_run.id)

    return EvalRunResponse(
        id=eval_run.id,
        suite_id=eval_run.suite_id,
        target=eval_run.target.value,
        status=eval_run.status.value,
        summary_metrics=eval_run.summary_metrics,
        started_at=eval_run.started_at.isoformat() if eval_run.started_at else None,
        finished_at=eval_run.finished_at.isoformat() if eval_run.finished_at else None,
        error_message=eval_run.error_message,
    )


@router.get("/eval-runs", response_model=List[EvalRunResponse])
def list_eval_runs(
    suite_id: int | None = None,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    query = db.query(EvalRun)
    if suite_id:
        suite = db.query(Suite).join(Project).filter(Suite.id == suite_id, Project.org_id == org.id).first()
        if not suite:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Suite not found")
        query = query.filter(EvalRun.suite_id == suite.id)
    else:
        # Filter by org via suites.
        suite_ids = db.query(Suite.id).join(Project).filter(Project.org_id == org.id).subquery()
        query = query.filter(EvalRun.suite_id.in_(suite_ids))

    runs = query.order_by(EvalRun.started_at.desc().nulls_last()).limit(100).all()
    return [
        EvalRunResponse(
            id=r.id,
            suite_id=r.suite_id,
            target=r.target.value,
            status=r.status.value,
            summary_metrics=r.summary_metrics,
            started_at=r.started_at.isoformat() if r.started_at else None,
            finished_at=r.finished_at.isoformat() if r.finished_at else None,
            error_message=r.error_message,
        )
        for r in runs
    ]


@router.get("/eval-runs/{eval_run_id}", response_model=EvalRunResponse)
def get_eval_run(
    eval_run_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    eval_run = (
        db.query(EvalRun)
        .join(Suite)
        .join(Project)
        .filter(EvalRun.id == eval_run_id, Project.org_id == org.id)
        .first()
    )
    if not eval_run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Eval run not found")
    return EvalRunResponse(
        id=eval_run.id,
        suite_id=eval_run.suite_id,
        target=eval_run.target.value,
        status=eval_run.status.value,
        summary_metrics=eval_run.summary_metrics,
        started_at=eval_run.started_at.isoformat() if eval_run.started_at else None,
        finished_at=eval_run.finished_at.isoformat() if eval_run.finished_at else None,
        error_message=eval_run.error_message,
    )


@router.get("/eval-runs/{eval_run_id}/results", response_model=List[EvalResultResponse])
def get_eval_run_results(
    eval_run_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    eval_run = (
        db.query(EvalRun)
        .join(Suite)
        .join(Project)
        .filter(EvalRun.id == eval_run_id, Project.org_id == org.id)
        .first()
    )
    if not eval_run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Eval run not found")

    from .models import EvalResult

    results = db.query(EvalResult).filter(EvalResult.eval_run_id == eval_run.id).all()
    return [
        EvalResultResponse(
            id=r.id,
            item_id=r.item_id,
            trace_id=r.trace_id,
            metric_scores=r.metric_scores,
            overall_score=r.overall_score,
            failure_categories=r.failure_categories,
            notes=r.notes,
        )
        for r in results
    ]


@router.get("/eval-runs/{eval_run_id}/events")
def stream_eval_run_events(
    eval_run_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """SSE stream for eval run progress updates."""
    eval_run = (
        db.query(EvalRun)
        .join(Suite)
        .join(Project)
        .filter(EvalRun.id == eval_run_id, Project.org_id == org.id)
        .first()
    )
    if not eval_run:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Eval run not found")

    def event_stream():
        import time
        last_status = None
        while True:
            db.refresh(eval_run)
            current_status = eval_run.status.value
            if current_status != last_status:
                yield f"data: {current_status}\n\n"
                last_status = current_status
            if current_status in ("completed", "failed"):
                break
            time.sleep(1)

    return StreamingResponse(event_stream(), media_type="text/event-stream")
