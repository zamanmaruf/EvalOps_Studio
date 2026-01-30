## Local development for EvalOps Studio

This document explains how to run EvalOps Studio locally in a reproducible, production-like way.

### Prerequisites

- **Operating system**: macOS, Linux, or Windows with WSL2.
- **Docker**: Docker Desktop (or compatible) with support for Docker Compose.
- **Node.js**: Recommended LTS version (for local Next.js dev, if desired).
- **pnpm**: Package manager for the frontend (`npm install -g pnpm`).
- **Python**: 3.11+ for running scripts/tests locally.

> The primary local workflow is via Docker Compose; Node and Python are only required if you want to run pieces outside Docker or run tests directly.

### File sharing configuration (macOS / Docker Desktop)

Docker Desktop must be allowed to mount the project directory. If you see errors related to volume mounts or file access:

1. Open **Docker Desktop → Settings → Resources → File Sharing**.
2. Add the EvalOps Studio repo directory (the folder containing this `docs` directory).
3. Apply and restart Docker Desktop if prompted.

All bind mounts are confined to the repository folder; no system or home directories are required.

### One-command local stack

The entire stack (web, api, worker, Postgres, Redis, MinIO) is brought up with:

```bash
docker compose -f infra/docker-compose.yml up --build
```

This will:

- Build and start the Next.js web app on port **3000**.
- Build and start the FastAPI backend on port **8000**.
- Start the Celery worker, PostgreSQL, Redis, and MinIO services.
- Run **Alembic migrations** on API startup (`alembic upgrade head`). Migrations live under `apps/api/alembic/`.
- Optionally run a demo seed script (`make seed`) to populate a demo org, user, and sample data.

> The `infra/docker-compose.yml` file includes healthchecks and simple wait-for-it logic so that dependent services (API, worker, web) only start once Postgres, Redis, and MinIO are healthy.

### Accessing the running stack

Once `docker compose` reports that services are healthy:

- **Marketing site + app UI**: `http://localhost:3000`
  - The homepage explains EvalOps Studio and offers a **Launch Demo** button.
  - Launch Demo takes you to the login page for the demo environment.
- **API docs**: `http://localhost:8000/docs`
  - FastAPI’s OpenAPI UI for inspecting and trying API endpoints.
- **MinIO console** (if exposed): `http://localhost:9001`
  - For browsing stored objects (traces, datasets, reports).

### Demo user and data

**Demo credentials:** `demo@evalops.local` / `demo1234`

The seed script (`make seed`) creates:

- A demo org, user, and project with `dev` / `staging` / `prod` environments.
- Sample traces (in **staging**), datasets, suites, eval runs, diffs, replays, and red-team runs.

If you change the seed script at [scripts/seed_demo.py](scripts/seed_demo.py) and want to rerun it inside Docker, rebuild the API image first:

```bash
docker compose -f infra/docker-compose.yml build api
make seed
```

### How to demonstrate the app

Use this flow to show others how EvalOps Studio works:

1. **Start the stack and seed data**
   ```bash
   docker compose -f infra/docker-compose.yml up --build
   make seed
   ```

2. **Open the app** at `http://localhost:3000`, click **Launch Demo**, then log in with `demo@evalops.local` / `demo1234`.

3. **Project & environment**  
   The app defaults to **Demo Project** and **staging** (where demo traces live). If the dashboard shows “No traces yet,” switch the **Env** dropdown to **staging**.

4. **Walkthrough**
   - **Dashboard** — Recent traces, eval runs, diffs, replays, red-team runs. Use “View all” to open each section.
   - **Traces** — Ingested LLM call traces; open a trace to see spans, cost, latency.
   - **Datasets** — Demo RAG dataset with versioned items.
   - **Suites** — Evaluation suite (metrics, thresholds).
   - **Eval Runs** — Baseline vs candidate runs and scores.
   - **Diff** — Compare two eval runs; regressions and deltas.
   - **Replay** — Re-run a trace against a new endpoint/config.
   - **Red-team** — Adversarial runs (e.g. prompt injection).
   - **Settings** — Audit log, retention policies, PII rules.

5. **API docs** — `http://localhost:8000/docs` for the OpenAPI UI and direct API exploration.

### Environment configuration

The stack reads configuration from environment variables defined in a root `.env` file and service-specific env files referenced in `infra/docker-compose.yml`. A sample configuration lives in `.env.example` and can be copied:

```bash
cp .env.example .env
```

Key settings include:

- Database connection (PostgreSQL).
- Redis URL.
- MinIO access key/secret.
- JWT secret keys.
- Optional external LLM API keys (e.g., `OPENAI_API_KEY`) for advanced evaluators.

### Local development workflows

While `docker compose` is the primary way to run EvalOps Studio, you can also work on services individually:

- **Web (Next.js)**:
  - Change directory to `apps/web`.
  - Install dependencies: `pnpm install`.
  - Run dev server: `pnpm dev`.
  - Ensure the API is running (via Docker or locally) and that the web app points to `http://localhost:8000`.

- **API (FastAPI)**:
  - Change directory to `apps/api`.
  - Create a virtual environment (e.g., with `uv` or `python -m venv .venv`) **inside the repo**.
  - Install dependencies with `pip` or `uv`.
  - Run the app with `uvicorn evalops_api.main:app --reload`.

- **Worker (Celery)**:
  - Change directory to `apps/worker` (or run from repo root with `PYTHONPATH` including `apps/api` and `packages/shared/python`).
  - Run: `celery -A evalops_worker.celery_app worker --loglevel=info`.
  - The worker needs **MinIO** (same env as API): `MINIO_ENDPOINT`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`. Docker Compose sets these for the worker service.

- **Migrations**:
  - From repo root: `make migrate` or `make upgrade` runs `alembic upgrade head` inside the API container. Ensure Postgres is up.
  - To generate a new migration: `cd apps/api && alembic revision --autogenerate -m "description"`.

- **Retention cleanup (periodic)**:
  - The `evalops.cleanup_retention` Celery task deletes traces and blobs older than retention policy thresholds. Schedule it via **Celery Beat** or an external cron.
  - Example Beat schedule: add `beat_schedule` in your Celery app config pointing `cleanup_retention` at the desired interval (e.g. daily).

### Tests

- **Python** (API, evaluators): From repo root, run `make test`. This runs `pytest tests` from `apps/api`. API tests expect a **test database** (default: `evalops_test`). Create it with `createdb evalops_test`, or set `TEST_DATABASE_URL`. Install deps first: `pip install -r apps/api/requirements.txt`.
- **E2E** (Playwright): Run `make e2e` after `make dev` and `make seed`. Before first run, install Playwright browsers: `cd apps/web && pnpm test:e2e:install`. See [docs/e2e.md](e2e.md) for prerequisites and the full verification flow.
- **TypeScript** (web): From `apps/web`, run `pnpm test` or `pnpm test:unit` when tests are added.

