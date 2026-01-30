## EvalOps Studio Architecture

### System overview

EvalOps Studio is a self-hosted LLM/RAG/agent reliability platform that supports the full lifecycle of **Trace → Evaluate → Diff → Replay → Gate**, plus red-teaming and governance.

At a high level:

- **Frontend (`apps/web`)**: Next.js (App Router, TypeScript, Tailwind, shadcn/ui, TanStack Query) provides a public marketing site and an authenticated product UI.
- **API (`apps/api`)**: Python FastAPI service exposes REST/SSE endpoints, implements auth/RBAC, manages ingest, evaluation orchestration, and governance.
- **Worker (`apps/worker`)**: Celery worker processes long-running jobs (eval runs, diffs, replays, red-team runs, retention cleanup).
- **PostgreSQL**: Primary relational store for entities and queryable trace/eval metadata.
- **MinIO**: S3-compatible object store for bulky artifacts (trace payloads, datasets, reports).
- **Redis**: Broker/result backend for Celery and simple rate limiting.

High-level data/control flow:

```mermaid
flowchart LR
  userApp[UserLLMApp] -->|EvalOpsSDK HTTP ingest| api[FastAPIApi]
  api -->|auth & RBAC| postgres[(PostgreSQL)]
  api -->|blobs (traces, datasets, reports)| minio[(MinIOS3)]
  api -->|jobs enqueue| redis[(Redis)]
  redis --> worker[CeleryWorker]
  worker --> postgres
  worker --> minio
  api -->|SSE progress| webApp[NextJsWeb]
  webApp -->|REST/JSON| api
```

### Core entities

The minimum-viable but production-grade data model includes:

- **Org / User / Membership / Roles**
  - `orgs`: tenant boundary; owns projects, datasets, suites, etc.
  - `users`: human accounts with email/password auth.
  - `memberships`: join table assigning users to orgs with a role.
  - Roles (org-level RBAC):
    - `OWNER`: full control over org, billing (future), and all resources.
    - `ADMIN`: manage projects, members, keys, retention/redaction.
    - `MEMBER`: create/update most resources within assigned projects.
    - `VIEWER`: read-only access to non-sensitive data.

- **Projects / Environments**
  - `projects`: logical grouping of traces, datasets, suites, etc. within an org.
  - `environments`: per-project envs (`dev`, `staging`, `prod`, etc.), used for isolation, retention, and API keys.

- **Auth & API Keys**
  - `users` store password hashes (argon2).
  - JWT access/refresh tokens for UI/API sessions.
  - `api_keys`: per project+environment keys with scopes:
    - `ingest:write`
    - `read:traces`
    - `run:evals`
  - API key secrets are hashed at rest and only shown once on creation.

- **Traces / Spans**
  - `traces`:
    - Core searchable columns: `trace_id`, `project_id`, `environment`, `started_at`, `duration_ms`, `cost_usd`, `status`, `model`, `safety_flags`, `summary_preview`.
    - `blob_path` pointing to MinIO object with full trace payload (inputs/outputs, attributes, retrieval/tool details).
  - `spans`:
    - `span_id`, `trace_id`, `parent_span_id`, `kind` (`retrieval|tool|model|system`), `name`, timestamps, `status`.
    - `attributes` (JSONB) for structured metadata.
    - `inputs_preview` / `outputs_preview` (small strings/JSON).
    - Optional `blob_path` for span-level payloads.

- **Datasets & Suites**
  - `datasets`: high-level description and tags.
  - `dataset_versions`: immutable snapshots (backed by MinIO objects).
  - `dataset_items` (or JSONB field): individual test items/questions with tags and metadata.
  - `suites`: configuration for evaluations (selected datasets, metrics, weights, thresholds, filters).

- **Evaluation Runs & Results**
  - `eval_runs`:
    - `suite_id`, `target` (`baseline|candidate`), `status`, `summary_metrics` (JSONB), `started_at`, `finished_at`.
  - `eval_results`:
    - Per item/trace metric scores, rubric notes, failure categories, references to traces.

- **Diffs**
  - `diffs`:
    - `baseline_eval_run_id`, `candidate_eval_run_id`.
    - Overall weighted score delta, per-metric deltas, regressions count.
    - Clustered failure summaries (rule-based).

- **Replays**
  - `replays`:
    - `source_trace_id`, `new_config` (prompt/model/retrieval settings), `status`.
    - Stored outputs and metric deltas.
    - Pointers to original and replayed traces/spans.

- **Red-team**
  - `redteam_templates`: scenario definitions with OWASP-style tags (prompt injection, data exfil, tool misuse, jailbreaking, cost/DoS).
  - `redteam_runs`: execution of templates against a target endpoint/model.
  - `redteam_findings`: per-scenario outcomes with severity and repro trace links.

- **Governance**
  - `audit_log`: `user_id`, `action`, `resource_type`, `resource_id`, `timestamp`, `metadata`.
  - `retention_policies`: per project/env settings for data retention (days) and PII redaction toggles.

### API route map (v1)

Top-level namespaces (all under `/v1`):

- **Auth**
  - `POST /v1/auth/register`
  - `POST /v1/auth/login`
  - `POST /v1/auth/refresh`
  - `POST /v1/auth/logout`

- **Orgs / Projects / Environments**
  - `GET /v1/orgs` / `POST /v1/orgs`
  - `GET /v1/orgs/{org_id}` / `PATCH /v1/orgs/{org_id}`
  - `GET /v1/orgs/{org_id}/members` / `POST /v1/orgs/{org_id}/members`
  - `GET /v1/projects` / `POST /v1/projects`
  - `GET /v1/projects/{project_id}` / `PATCH /v1/projects/{project_id}`
  - `GET /v1/projects/{project_id}/environments` / `POST /v1/projects/{project_id}/environments`

- **API Keys**
  - `GET /v1/projects/{project_id}/api-keys`
  - `POST /v1/projects/{project_id}/api-keys`
  - `DELETE /v1/api-keys/{api_key_id}`

- **Ingestion**
  - `POST /v1/ingest` — EvalOps JSON ingest format (default path).
  - `POST /v1/otlp` — minimal OTLP over HTTP for traces (stretch; may be deferred).

- **Traces**
  - `GET /v1/traces` — list/search with filters (project, env, model, status, cost/latency ranges, safety flags).
  - `GET /v1/traces/{trace_id}` — summary + spans + previews.
  - `GET /v1/traces/{trace_id}/payload` — full trace payload (MinIO blob).

- **Datasets**
  - `GET /v1/datasets` / `POST /v1/datasets`
  - `GET /v1/datasets/{dataset_id}` / `PATCH /v1/datasets/{dataset_id}`
  - `POST /v1/datasets/{dataset_id}/versions` — upload CSV/JSONL.
  - `GET /v1/datasets/{dataset_id}/versions`

- **Suites & Eval runs**
  - `GET /v1/suites` / `POST /v1/suites`
  - `GET /v1/suites/{suite_id}` / `PATCH /v1/suites/{suite_id}`
  - `POST /v1/suites/{suite_id}/runs` — start eval run.
  - `GET /v1/eval-runs` / `GET /v1/eval-runs/{eval_run_id}`
  - `GET /v1/eval-runs/{eval_run_id}/results`
  - `GET /v1/eval-runs/{eval_run_id}/events` — SSE progress stream.

- **Diffs**
  - `POST /v1/diffs` — create diff between two eval runs.
  - `GET /v1/diffs/{diff_id}` — summary, per-metric deltas, regressions.

- **Replays**
  - `POST /v1/replays` — start replay from trace with new config.
  - `GET /v1/replays/{replay_id}`

- **Red-team**
  - `GET /v1/redteam/templates`
  - `POST /v1/redteam/runs`
  - `GET /v1/redteam/runs` / `GET /v1/redteam/runs/{redteam_run_id}`
  - `GET /v1/redteam/runs/{redteam_run_id}/findings`

- **Settings / Governance**
  - `GET /v1/settings/audit-log`
  - `GET /v1/projects/{project_id}/retention-policies` / `PUT /v1/projects/{project_id}/retention-policies`
  - `GET /v1/projects/{project_id}/pii-rules` / `PUT /v1/projects/{project_id}/pii-rules`

### Data storage strategy

- **PostgreSQL**
  - Authoritative store for all relational entities and **searchable metadata**:
    - Orgs, users, memberships, projects, environments.
    - API keys (hashed), audit logs, retention/PII configs.
    - Trace and span summaries (with small previews and key metrics).
    - Dataset metadata, suites, eval runs/results, diffs, replays, red-team runs/findings.
  - Heavy JSON is stored in JSONB only when it remains queryable and reasonably small (e.g., metric breakdowns, evaluator outputs).

- **MinIO**
  - Bulky, possibly sensitive artifacts:
    - Full trace payloads (nested spans, full inputs/outputs, retrieval context).
    - Dataset source files and exported snapshots.
    - Detailed evaluation reports and red-team reports.
    - Replay bundles (original vs replayed context and outputs).
  - Objects are referenced from DB rows via stable `blob_path`/`object_key`.

- **Redis**
  - Celery broker/result backend for background jobs.
  - Backing store for simple rate-limiting tokens and possibly short-lived caches (e.g., temporary OTLP conversion state).

### Security model

- **Authentication**
  - Email + password for users with argon2 password hashing.
  - JWT access tokens (short-lived) and refresh tokens (longer-lived) issued by the API.
  - SDK/API key authentication for machine clients on ingest and automation endpoints.

- **RBAC**
  - Org-level roles (OWNER, ADMIN, MEMBER, VIEWER) enforced through FastAPI dependencies on every route.
  - Project-level scoping via path parameters and API key configuration.
  - Certain endpoints (e.g., retention, PII config, API key management) restricted to OWNER/ADMIN.

- **Audit logging**
  - All create/update/delete operations recorded with:
    - `user_id` (or `api_key_id`), action, resource type/id, timestamp, metadata snapshot.
  - Sensitive reads (e.g., full trace payload download, dataset exports) are audit-logged as well.

- **PII redaction & retention**
  - Ingest pipeline runs configurable PII redaction:
    - Regex rules (e.g., emails, phone numbers, credit cards).
    - Key-based rules (e.g., `email`, `phone`, `ssn`).
  - Default behavior: **only redacted payloads are stored**, and raw payloads are dropped unless explicitly enabled in project/env config.
  - Retention policies define how long to keep data (DB + MinIO) per project/env.
  - Celery retention jobs periodically delete expired rows and objects.

- **Rate limiting**
  - Ingest and auth endpoints are protected by simple Redis-backed rate limiting to defend against abuse and accidental overload.

