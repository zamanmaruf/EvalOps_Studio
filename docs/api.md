## EvalOps Studio API Overview

This document provides a high-level overview of the EvalOps Studio HTTP API. The authoritative, up-to-date reference is the generated OpenAPI schema exposed by the FastAPI service at `/docs` and `/openapi.json`.

### Authentication

#### User auth (JWT)

- **Register**
  - `POST /v1/auth/register`
  - Body: `{ "email": string, "password": string, "full_name": string }`
  - Behavior: creates a new user and an initial org; returns basic user info.

- **Login**
  - `POST /v1/auth/login`
  - Body: `{ "email": string, "password": string }`
  - Response: `{ "access_token": string, "refresh_token": string, "token_type": "bearer" }`

- **Refresh**
  - `POST /v1/auth/refresh`
  - Body: `{ "refresh_token": string }`
  - Response: new access/refresh token pair.

- **Logout**
  - `POST /v1/auth/logout`
  - Requires `Authorization: Bearer <access_token>`.
  - Response: `{ "ok": true }`. Clients should discard access and refresh tokens.

All authenticated user requests must include:

```http
Authorization: Bearer <access_token>
```

#### API keys

Machine clients (SDKs, CI, services) use project+environment-scoped API keys created via the UI or management endpoints.

- **Create API key**
  - `POST /v1/projects/{project_id}/api-keys`
  - Body:
    ```json
    {
      "name": "ingest-key-dev",
      "environment": "dev",
      "scopes": ["ingest:write", "read:traces"]
    }
    ```
  - Response: key metadata plus **one-time** plain-text secret:
    ```json
    {
      "id": "apk_123",
      "name": "ingest-key-dev",
      "environment": "dev",
      "scopes": ["ingest:write", "read:traces"],
      "secret": "evalops_apk_...."
    }
    ```

- **Use API key**
  - Preferred header:
    ```http
    Authorization: Bearer <api_key_secret>
    ```
  - or:
    ```http
    X-EvalOps-Key: <api_key_secret>
    ```

The backend resolves the key to a project/environment and allowed scopes, then applies RBAC checks.

### Ingest API (`/v1/ingest`)

The primary ingest endpoint accepts batches of traces and spans in the **EvalOps JSON ingest format**, which is shared between the backend and SDKs via `packages/shared`.

- **Endpoint**
  - `POST /v1/ingest`
  - Auth: API key with `ingest:write` scope.
  - Content-Type: `application/json`

- **Request body (simplified)**

```json
{
  "trace_id": "external-trace-id-123",
  "project_key": "support-bot",
  "environment": "prod",
  "metadata": {
    "session_id": "sess_abc",
    "user_id": "user_123"
  },
  "spans": [
    {
      "span_id": "root-span-1",
      "parent_span_id": null,
      "kind": "system",
      "name": "chat_session",
      "start_time": "2025-01-01T12:00:00.000Z",
      "end_time": "2025-01-01T12:00:03.500Z",
      "status": "ok",
      "attributes": {
        "model": "gpt-4.1-mini"
      },
      "inputs_preview": {
        "messages": [
          {
            "role": "user",
            "content": "Where is my order?"
          }
        ]
      },
      "outputs_preview": {
        "messages": [
          {
            "role": "assistant",
            "content": "Let me check that for you..."
          }
        ]
      },
      "llm": {
        "provider": "openai",
        "model": "gpt-4.1-mini",
        "prompt_tokens": 120,
        "completion_tokens": 60,
        "cost_usd": 0.0012
      }
    }
  ]
}
```

The full canonical schema is defined in:

- Python: `packages/shared/python/evalops_ingest.py`
- TypeScript: `packages/shared/ts/ingest.ts`

#### Ingest behavior

On successful ingest:

- The API validates the payload against the shared schema.
- PII redaction rules are applied to inputs/outputs and attributes.
- A `Trace` row is created or updated (idempotent by `trace_id`/project/env).
- `Span` rows are inserted/updated for each span in the batch.
- Full, bulky payloads may be compressed and stored in MinIO, with pointers kept in the DB.

The response returns a summary:

```json
{
  "trace_id": "trace_abc123",
  "created": true,
  "span_count": 5
}
```

### Traces API

- **List traces**
  - `GET /v1/traces?project_id=...&environment=...&model=...`
  - Filters:
    - `project_id`, `environment`
    - `model`, `status`
    - `min_cost`, `max_cost`
    - `min_latency`, `max_latency`
    - `has_safety_violations`
    - pagination (`page`, `page_size`).

- **Get trace detail**
  - `GET /v1/traces/{trace_id}`
  - Returns trace summary and spans with previews.

- **Download full payload**
  - `GET /v1/traces/{trace_id}/payload`
  - Returns full JSON payload fetched from MinIO.
  - Access is RBAC-protected and audit-logged.

### Datasets, suites, and eval runs

The dataset and evaluation endpoints follow a conventional pattern:

- **Datasets**
  - `GET /v1/datasets` / `POST /v1/datasets`
  - `GET /v1/datasets/{dataset_id}`
  - `POST /v1/datasets/{dataset_id}/versions` (CSV/JSONL upload)
  - `GET /v1/datasets/{dataset_id}/versions`

- **Suites**
  - `GET /v1/suites` / `POST /v1/suites`
  - `GET /v1/suites/{suite_id}` / `PATCH /v1/suites/{suite_id}`

- **Eval runs**
  - `POST /v1/suites/{suite_id}/runs` — enqueue eval run.
  - `GET /v1/eval-runs` / `GET /v1/eval-runs/{eval_run_id}`
  - `GET /v1/eval-runs/{eval_run_id}/results`
  - `GET /v1/eval-runs/{eval_run_id}/events` — SSE stream with job progress.

Exact request/response schemas will be enforced via Pydantic models and documented in the generated OpenAPI spec as the implementation is built.

### Diff, replay, and red-team

- **Diffs**
  - `POST /v1/diffs` — create diff between baseline and candidate eval runs. Body: `baseline_eval_run_id`, `candidate_eval_run_id`. A background task computes `per_metric_deltas`, `overall_score_delta`, and `regression_summaries`.
  - `GET /v1/diffs`, `GET /v1/diffs/{diff_id}` — list diffs or fetch diff summary, deltas, and regression summaries.

- **Replays**
  - `POST /v1/replays` — start replay from a source trace with new config. Body: `project_id`, `source_trace_id`, `target_endpoint` (optional but required for execution), `new_config` (JSON).
  - `GET /v1/replays`, `GET /v1/replays?project_id=...` — list replays.
  - `GET /v1/replays/{replay_id}` — fetch replay details, `metric_deltas`, and `replayed_trace_id` when complete.

- **Red-team**
  - `GET /v1/redteam/templates` — list scenario templates.
  - `POST /v1/redteam/runs` — execute red-team suite against a project/env.
  - `GET /v1/redteam/runs` / `GET /v1/redteam/runs/{redteam_run_id}`
  - `GET /v1/redteam/runs/{redteam_run_id}/findings`

Each of these areas will have more detailed, endpoint-level documentation once implemented, but the shapes above set the initial contracts for the rest of the system.

