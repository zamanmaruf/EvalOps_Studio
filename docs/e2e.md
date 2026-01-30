# E2E testing (Playwright)

End-to-end tests run in a real browser against the running web app and API.

## Prerequisites

- **Stack running**: `make dev` (or `docker compose -f infra/docker-compose.yml up -d`).
- **Demo data seeded**: `make seed`.
- **Node/pnpm**: For running Playwright from the host.

Ensure the web app is reachable at `http://localhost:3000` and the API at `http://localhost:8000`. The app uses `NEXT_PUBLIC_API_BASE_URL`; Docker Compose sets this for the web service.

## Install

From repo root:

```bash
pnpm install
cd apps/web && pnpm test:e2e:install
```

(Or `pnpm exec playwright install chromium`. The lockfile includes `@playwright/test`; install browsers once.)

## Run E2E tests

From repo root:

```bash
make e2e
```

Or from `apps/web`:

```bash
pnpm test:e2e
```

Tests live under `apps/web/e2e/` and cover:

- **Auth**: Login (demo credentials), logout.
- **Navigation**: Sidebar links (Dashboard, Traces, Datasets, Suites, Eval Runs, Diff, Replay, Red-team, Settings).
- **Project / environment**: Header dropdowns, Traces list respecting selection.
- **Dashboard**: Widgets, “View all” links.
- **CRUD smoke**: Create dataset, suite, diff.
- **Detail pages**: Trace, dataset, eval run, diff, replay, red-team run (when data exists).
- **Replay / Red-team create**: New replay form (source trace, target endpoint), new red-team run form.

Use demo user `demo@evalops.local` / `demo1234` (seeded by `make seed`).

## 100% verification

To confirm the project is fully verified:

1. `make dev` — start stack.
2. `make seed` — seed demo data.
3. `make test` — API tests (pytest).
4. `make e2e` — E2E tests (Playwright).

All should pass. API tests use a **test database** (`evalops_test`); create it with `createdb evalops_test` or set `TEST_DATABASE_URL` when running `make test` outside Docker.
