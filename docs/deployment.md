# EvalOps Studio – Production deployment

This document describes how to run EvalOps Studio in production: environment configuration, Docker Compose, HTTPS via a reverse proxy, health checks, migrations, backup/restore, and logging.

## Prerequisites

- **Docker** and **Docker Compose** (or compatible) to run the stack.
- **PostgreSQL 16**, **Redis 7**, and **MinIO** (or S3-compatible storage). The default setup runs these via Compose; you can instead use managed Postgres/Redis and external S3.

## Environment variables

Use a `.env` file (or inject env in your orchestrator). Copy from `.env.example` and override for production.

| Variable | Purpose | Production |
|----------|---------|------------|
| `ENV` | `development` or `production` | Set `ENV=production`. |
| `CORS_ORIGINS` | Comma‑separated allowed origins | Set to your frontend origin(s), e.g. `https://app.example.com`. Do not use `*` with credentials. |
| `API_JWT_SECRET` | Signing secret for JWT | **Must** be changed from `change_me_in_prod`. Use a long, random secret. The API refuses to start if `ENV=production` and this is still the default. |
| `POSTGRES_*`, `REDIS_URL`, `MINIO_*` | DB, broker, object storage | Use strong passwords and restrict access. Prefer managed Postgres/Redis and S3 where possible. |
| `RATE_LIMIT_AUTH_PER_MIN` | Auth rate limit (per IP) | Default `60`. Adjust as needed. |
| `RATE_LIMIT_INGEST_PER_MIN` | Ingest rate limit (per API key) | Default `300`. Adjust as needed. |

**Secrets:** Never commit production secrets. Store them in a secrets manager or secure env config. Rotate `API_JWT_SECRET`, DB, and MinIO credentials periodically.

## Running with Docker Compose

The stack is defined in `infra/docker-compose.yml`: **postgres**, **redis**, **minio**, **api**, **worker**, **web**.

- **Local / dev:**  
  `make dev` or `docker compose -f infra/docker-compose.yml up --build`.  
  Uses `ENV=development`, `CORS_ORIGINS=*`, and default `.env` values.

- **Production:**  
  Set `ENV=production`, `CORS_ORIGINS=https://your-app.example.com`, and override `API_JWT_SECRET` and DB/MinIO credentials in `.env` (or equivalent). Do not bind‑mount secret files into containers unless you manage them securely. Run:

  ```bash
  docker compose -f infra/docker-compose.yml up -d
  ```

  Ensure the API and worker use the same `.env` (or env override) so JWT, DB, and MinIO match.

## HTTPS and reverse proxy

Put a reverse proxy (Nginx, Caddy, etc.) in front of the API and the web app. Terminate TLS at the proxy.

- **API:** upstream `http://api:8000` (or `localhost:8000` if same host).  
- **Web:** upstream `http://web:3000` (or `localhost:3000`).

Expose at least:

- `https://api.example.com` → API (including `/healthz`, `/ready`, `/docs`, `/openapi.json`).
- `https://app.example.com` → Web.

Example **Caddy** snippet (adjust hostnames and upstreams):

```caddy
api.example.com {
    reverse_proxy localhost:8000
}

app.example.com {
    reverse_proxy localhost:3000
}
```

Example **Nginx** snippet:

```nginx
server {
    listen 443 ssl;
    server_name api.example.com;
    # ssl_certificate, ssl_certificate_key, etc.

    location / {
        proxy_pass http://localhost:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Point the frontend at the API via `NEXT_PUBLIC_API_BASE_URL` (e.g. `https://api.example.com`).

## Migrations

Migrations run automatically on API startup (`alembic upgrade head`). To run them manually (e.g. from host):

```bash
make upgrade
```

Ensure the API can reach Postgres (e.g. `POSTGRES_HOST=postgres` when running in Compose).

## Health checks

- **Liveness:** `GET /healthz` – process is alive. Returns `{"status":"ok"}`.
- **Readiness:** `GET /ready` – Postgres, Redis, and MinIO are reachable. Returns `200` with `{"status":"ok","checks":{...}}` when ready, or `503` with `{"status":"not ready","checks":{...}}` otherwise.

Use these for orchestration (e.g. Kubernetes probes or Compose `healthcheck`).

**Docker Compose** example:

```yaml
api:
  healthcheck:
    test: ["CMD", "curl", "-f", "http://localhost:8000/healthz"]
    interval: 10s
    timeout: 5s
    retries: 3
```

**Kubernetes** example:

```yaml
livenessProbe:
  httpGet:
    path: /healthz
    port: 8000
  initialDelaySeconds: 10
  periodSeconds: 10
readinessProbe:
  httpGet:
    path: /ready
    port: 8000
  initialDelaySeconds: 5
  periodSeconds: 5
```

## Backup and restore

### Postgres

- **Backup:**  
  `pg_dump -h <host> -U <user> -d evalops -Fc -f evalops.dump`

- **Restore:**  
  `pg_restore -h <host> -U <user> -d evalops --clean --if-exists evalops.dump`

Adjust connection params for your setup. Run backups during low traffic and retain per your policy.

### MinIO (traces, datasets)

- Use `mc` (MinIO Client) to mirror buckets, or your vendor’s backup tools.  
- Buckets: `evalops-traces`, `evalops-datasets` (see `MINIO_BUCKET_*`).

Example:

```bash
mc alias set myminio http://minio:9000 <access> <secret>
mc mirror myminio/evalops-traces /backup/evalops-traces
```

Retention and PII config (per project/env) affect what you store; see governance and retention tasks.

## Logging and operations

- **API and worker** log to stdout/stderr. In production, `ENV=production` enables **JSON** log lines (timestamp, level, message, optional `request_id`, `path`, `method`, `status`, `duration_ms`).
- Collect logs with your normal stack (e.g. Fluent Bit, CloudWatch, Datadog). Filter by `logger` or `message` as needed.
- **Request logging:** Each request gets a `request_id`; 5xx responses log the traceback with `request_id` for correlation.

## Rate limiting

Auth (login/register) and ingest are rate‑limited via Redis (fixed window, 60s). Limits are configurable with `RATE_LIMIT_AUTH_PER_MIN` and `RATE_LIMIT_INGEST_PER_MIN`. If Redis is unavailable, the limiter fails open (requests succeed; a warning is logged).

## Summary checklist

- [ ] `ENV=production`, `CORS_ORIGINS` set to your frontend origin(s).
- [ ] `API_JWT_SECRET` changed from default; DB and MinIO use strong, non‑default credentials.
- [ ] HTTPS terminated at reverse proxy; API and web upstreams configured.
- [ ] Health checks (`/healthz`, `/ready`) used by your orchestrator.
- [ ] Backups for Postgres and MinIO scheduled and tested.
- [ ] Log aggregation and alerting in place for API/worker.
