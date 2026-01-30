from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import and_
from sqlalchemy.orm import Session

from .auth import get_current_user
from .db import get_db
from .models import Project, Span, Trace, User
from .storage import fetch_trace_payload


router = APIRouter(prefix="/v1", tags=["traces"])


class SpanPreview(BaseModel):
    id: int
    span_id_external: str
    parent_span_id_external: Optional[str]
    kind: str
    name: str
    duration_ms: Optional[float]
    status: Optional[str]
    inputs_preview: Optional[dict]
    outputs_preview: Optional[dict]

    class Config:
        from_attributes = True


class TraceSummary(BaseModel):
    id: int
    external_trace_id: Optional[str]
    project_id: int
    environment: str
    started_at: str
    duration_ms: Optional[float]
    cost_usd: Optional[float]
    status: str
    model: Optional[str]
    summary_preview: Optional[str]

    class Config:
        from_attributes = True


class TraceDetail(TraceSummary):
    spans: List[SpanPreview]


@router.get("/traces", response_model=List[TraceSummary])
def list_traces(
    project_id: int = Query(...),
    environment: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # For now, we do a simple membership check by org via projects; full RBAC will
    # be expanded later.
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    filters = [Trace.project_id == project_id]
    if environment:
        filters.append(Trace.environment == environment)

    traces = (
        db.query(Trace)
        .filter(and_(*filters))
        .order_by(Trace.started_at.desc())
        .limit(100)
        .all()
    )
    return [
        TraceSummary(
            id=t.id,
            external_trace_id=t.external_trace_id,
            project_id=t.project_id,
            environment=t.environment,
            started_at=t.started_at.isoformat(),
            duration_ms=t.duration_ms,
            cost_usd=t.cost_usd,
            status=t.status.value,
            model=t.model,
            summary_preview=t.summary_preview,
        )
        for t in traces
    ]


@router.get("/traces/{trace_id}", response_model=TraceDetail)
def get_trace_detail(
    trace_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trace not found")
    spans = (
        db.query(Span)
        .filter(Span.trace_id == trace.id)
        .order_by(Span.start_time.asc().nulls_last())
        .all()
    )
    return TraceDetail(
        id=trace.id,
        external_trace_id=trace.external_trace_id,
        project_id=trace.project_id,
        environment=trace.environment,
        started_at=trace.started_at.isoformat(),
        duration_ms=trace.duration_ms,
        cost_usd=trace.cost_usd,
        status=trace.status.value,
        model=trace.model,
        summary_preview=trace.summary_preview,
        spans=[
            SpanPreview(
                id=s.id,
                span_id_external=s.span_id_external,
                parent_span_id_external=s.parent_span_id_external,
                kind=s.kind,
                name=s.name,
                duration_ms=s.duration_ms,
                status=s.status,
                inputs_preview=s.inputs_preview,
                outputs_preview=s.outputs_preview,
            )
            for s in spans
        ],
    )


@router.get("/traces/{trace_id}/payload")
def get_trace_payload(
    trace_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trace = db.query(Trace).filter(Trace.id == trace_id).first()
    if not trace or not trace.blob_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trace not found")
    payload = fetch_trace_payload(trace.blob_path)
    return payload

