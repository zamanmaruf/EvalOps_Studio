from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class SpanKind(str, Enum):
    RETRIEVAL = "retrieval"
    TOOL = "tool"
    MODEL = "model"
    SYSTEM = "system"


class SpanStatus(str, Enum):
    OK = "ok"
    ERROR = "error"
    CANCELLED = "cancelled"


class LlmSpanInfo(BaseModel):
    """LLM-specific metadata attached to a span.

    This keeps provider-specific fields out of the generic attributes map and
    makes it easier to compute costs and token usage.
    """

    provider: Optional[str] = Field(
        default=None, description="LLM provider identifier (e.g., openai, anthropic)."
    )
    model: Optional[str] = Field(
        default=None, description="Model name used for this span."
    )
    prompt_tokens: Optional[int] = Field(
        default=None, description="Number of prompt tokens."
    )
    completion_tokens: Optional[int] = Field(
        default=None, description="Number of completion tokens."
    )
    cost_usd: Optional[float] = Field(
        default=None, description="Estimated cost in USD for this span."
    )


class SpanIngest(BaseModel):
    """Single span record in the EvalOps ingest format.

    This structure is intentionally stable so that SDKs in other languages can
    mirror it and rely on the same semantics.
    """

    span_id: str = Field(..., description="Caller-supplied span identifier.")
    parent_span_id: Optional[str] = Field(
        default=None, description="Parent span identifier, if any."
    )
    kind: SpanKind = Field(..., description="Span kind (retrieval, tool, model, system).")
    name: str = Field(..., description="Human-readable span name.")

    start_time: str = Field(
        ...,
        description="Span start timestamp in ISO-8601 format with timezone (e.g., 2025-01-01T12:00:00.000Z).",
    )
    end_time: Optional[str] = Field(
        default=None,
        description="Span end timestamp in ISO-8601 format. If omitted, duration_ms should be provided.",
    )
    duration_ms: Optional[float] = Field(
        default=None,
        description="Span duration in milliseconds. Optional if start/end times are provided.",
    )

    status: SpanStatus = Field(
        default=SpanStatus.OK,
        description="Final status of the span (ok, error, cancelled).",
    )

    attributes: Dict[str, Any] = Field(
        default_factory=dict,
        description="Structured metadata attached to the span. Must be JSON-serializable.",
    )

    inputs_preview: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Small, redacted preview of span inputs suitable for quick display.",
    )
    outputs_preview: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Small, redacted preview of span outputs suitable for quick display.",
    )

    blob_ref: Optional[str] = Field(
        default=None,
        description=(
            "Optional external reference to full span payload already stored in object "
            "storage. If provided, the ingest pipeline may choose to skip re-uploading."
        ),
    )

    llm: Optional[LlmSpanInfo] = Field(
        default=None,
        description="Optional LLM-specific metadata (model, tokens, cost) for this span.",
    )


class TraceIngestPayload(BaseModel):
    """Top-level trace ingest payload.

    This structure is designed to be sent over HTTP by SDKs and services.
    The backend will enrich it with org/project/environment context based
    on the API key and request metadata.
    """

    trace_id: Optional[str] = Field(
        default=None,
        description=(
            "External trace identifier supplied by the client. If omitted, the backend "
            "will generate a stable identifier."
        ),
    )

    project_key: Optional[str] = Field(
        default=None,
        description=(
            "Optional human-friendly project key. The primary project association is "
            "derived from the API key, but this can be used for additional routing or "
            "validation."
        ),
    )

    environment: Optional[str] = Field(
        default=None,
        description=(
            "Logical environment name (e.g., dev, staging, prod). This should normally "
            "match the environment bound to the API key."
        ),
    )

    metadata: Dict[str, Any] = Field(
        default_factory=dict,
        description="Small key/value metadata about the trace (session id, user id, tags, etc.).",
    )

    spans: List[SpanIngest] = Field(
        default_factory=list,
        description="Flat list of spans belonging to this trace.",
    )

