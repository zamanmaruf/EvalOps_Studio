from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from evalops_ingest import SpanIngest, TraceIngestPayload

from .db import get_db
from .ingest_dependencies import IngestAuthContext, get_ingest_auth_context
from .models import Span, Trace, TraceStatus
from .rate_limit import rate_limit_ingest
from .pii import redact_payload
from .storage import store_trace_payload


router = APIRouter(prefix="/v1", tags=["ingest"])


def _parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    # Rely on fromisoformat after trimming trailing Z if present.
    if ts.endswith("Z"):
        ts = ts[:-1] + "+00:00"
    return datetime.fromisoformat(ts)


@router.post("/ingest")
def ingest_trace(
    payload: TraceIngestPayload,
    auth_ctx: IngestAuthContext = Depends(get_ingest_auth_context),
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit_ingest),
):
    """Primary ingest endpoint for EvalOps JSON traces."""
    auth_ctx.require_scope("ingest:write")

    # Compute simple summary metrics.
    durations: List[float] = []
    total_cost = 0.0
    model_name: str | None = None
    for span in payload.spans:
        if span.duration_ms is not None:
            durations.append(span.duration_ms)
        if span.llm and span.llm.cost_usd is not None:
            total_cost += span.llm.cost_usd
        if not model_name and span.llm and span.llm.model:
            model_name = span.llm.model

    duration_ms = max(durations) if durations else None
    external_trace_id = payload.trace_id or ""

    started_at = None
    for span in payload.spans:
        s = _parse_iso(span.start_time)
        if not started_at or (s and s < started_at):
            started_at = s
    if not started_at:
        started_at = datetime.utcnow()

    # Store full payload (with redacted content) in MinIO.
    redacted_spans = []
    for span in payload.spans:
        span_dict = span.model_dump()
        span_dict["attributes"] = redact_payload(span_dict.get("attributes") or {})
        span_dict["inputs_preview"] = redact_payload(span_dict.get("inputs_preview") or {}) if span.inputs_preview else None
        span_dict["outputs_preview"] = redact_payload(span_dict.get("outputs_preview") or {}) if span.outputs_preview else None
        redacted_spans.append(span_dict)
    redacted_payload = payload.model_copy(update={"spans": redacted_spans}).model_dump()

    blob_path = store_trace_payload(
        project_id=auth_ctx.project.id,
        trace_id=external_trace_id or "generated",
        payload=redacted_payload,
    )

    # Idempotent upsert by external trace id + project + environment.
    env = payload.environment or auth_ctx.api_key.environment
    trace = (
        db.query(Trace)
        .filter(
            Trace.project_id == auth_ctx.project.id,
            Trace.environment == env,
            Trace.external_trace_id == external_trace_id,
        )
        .first()
    )
    if not trace:
        trace = Trace(
            project_id=auth_ctx.project.id,
            environment=env,
            external_trace_id=external_trace_id,
        )
        db.add(trace)

    trace.started_at = started_at
    trace.duration_ms = duration_ms
    trace.cost_usd = total_cost or None
    trace.status = TraceStatus.OK
    trace.model = model_name
    trace.summary_preview = (payload.metadata or {}).get("summary") or None
    trace.blob_path = blob_path

    # Clear existing spans if present to keep idempotency simple.
    if trace.id:
        db.query(Span).filter(Span.trace_id == trace.id).delete()

    db.flush()

    # Insert span rows.
    for span in payload.spans:
        s_start = _parse_iso(span.start_time)
        s_end = _parse_iso(span.end_time)
        db.add(
            Span(
                trace_id=trace.id,
                span_id_external=span.span_id,
                parent_span_id_external=span.parent_span_id,
                kind=span.kind.value,
                name=span.name,
                start_time=s_start,
                end_time=s_end,
                duration_ms=span.duration_ms,
                status=span.status.value,
                attributes=span.attributes,
                inputs_preview=span.inputs_preview,
                outputs_preview=span.outputs_preview,
                blob_path=span.blob_ref,
                cost_usd=(span.llm.cost_usd if span.llm and span.llm.cost_usd is not None else None),
            )
        )

    db.commit()

    return {
        "trace_id": trace.id,
        "external_trace_id": external_trace_id,
        "span_count": len(payload.spans),
        "created": True,
    }

