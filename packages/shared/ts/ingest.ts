export type SpanKind = "retrieval" | "tool" | "model" | "system";

export type SpanStatus = "ok" | "error" | "cancelled";

export interface LlmSpanInfo {
  /**
   * LLM provider identifier (e.g., openai, anthropic).
   */
  provider?: string;
  /**
   * Model name used for this span.
   */
  model?: string;
  /**
   * Number of prompt tokens.
   */
  promptTokens?: number;
  /**
   * Number of completion tokens.
   */
  completionTokens?: number;
  /**
   * Estimated cost in USD for this span.
   */
  costUsd?: number;
}

export interface SpanIngest {
  /**
   * Caller-supplied span identifier.
   */
  spanId: string;
  /**
   * Parent span identifier, if any.
   */
  parentSpanId?: string | null;

  /**
   * Span kind (retrieval, tool, model, system).
   */
  kind: SpanKind;

  /**
   * Human-readable span name.
   */
  name: string;

  /**
   * Span start timestamp in ISO-8601 format with timezone
   * (e.g., 2025-01-01T12:00:00.000Z).
   */
  startTime: string;

  /**
   * Span end timestamp in ISO-8601 format. If omitted, durationMs
   * should be provided.
   */
  endTime?: string;

  /**
   * Span duration in milliseconds. Optional if start/end times are provided.
   */
  durationMs?: number;

  /**
   * Final status of the span (ok, error, cancelled).
   */
  status?: SpanStatus;

  /**
   * Structured metadata attached to the span. Must be JSON-serializable.
   */
  attributes?: Record<string, unknown>;

  /**
   * Small, redacted preview of span inputs suitable for quick display.
   */
  inputsPreview?: Record<string, unknown> | null;

  /**
   * Small, redacted preview of span outputs suitable for quick display.
   */
  outputsPreview?: Record<string, unknown> | null;

  /**
   * Optional external reference to full span payload already stored in
   * object storage. If provided, the ingest pipeline may choose to skip
   * re-uploading.
   */
  blobRef?: string | null;

  /**
   * Optional LLM-specific metadata (model, tokens, cost) for this span.
   */
  llm?: LlmSpanInfo;
}

export interface TraceIngestPayload {
  /**
   * External trace identifier supplied by the client. If omitted,
   * the backend will generate a stable identifier.
   */
  traceId?: string;

  /**
   * Optional human-friendly project key. The primary project association
   * is derived from the API key, but this can be used for additional
   * routing or validation.
   */
  projectKey?: string;

  /**
   * Logical environment name (e.g., dev, staging, prod). This should
   * normally match the environment bound to the API key.
   */
  environment?: string;

  /**
   * Small key/value metadata about the trace (session id, user id, tags, etc.).
   */
  metadata?: Record<string, unknown>;

  /**
   * Flat list of spans belonging to this trace.
   */
  spans: SpanIngest[];
}

