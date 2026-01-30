import logging
import time
import uuid

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.requests import Request

from .logging_config import LOG_REQUEST, configure_logging
from .routers_auth import router as auth_router


def _run_migrations() -> None:
    import os
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from alembic import command
    from alembic.config import Config
    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    command.upgrade(alembic_cfg, "head")
from .routers_api_keys import router as api_keys_router
from .routers_datasets import router as datasets_router
from .routers_diffs import router as diffs_router
from .routers_eval_runs import router as eval_runs_router
from .routers_ingest import router as ingest_router
from .routers_orgs import router as orgs_router
from .routers_projects import router as projects_router
from .routers_redteam import router as redteam_router
from .routers_replays import router as replays_router
from .routers_governance import router as governance_router
from .routers_suites import router as suites_router
from .routers_traces import router as traces_router

from .auth import get_current_user
from .config import get_settings, validate_production_secrets
from .health import check_readiness
from .models import User

_run_migrations()
_settings = get_settings()
validate_production_secrets(_settings)
configure_logging()

app = FastAPI(title="EvalOps Studio API", version="0.1.0")

_request_log = logging.getLogger(LOG_REQUEST)


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    request_id = str(uuid.uuid4())
    request.state.request_id = request_id
    start = time.perf_counter()
    try:
        response = await call_next(request)
        status = response.status_code
    except Exception as exc:
        duration_ms = (time.perf_counter() - start) * 1000
        _request_log.exception(
            "request 5xx",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status": 500,
                "duration_ms": round(duration_ms, 2),
            },
        )
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})
    duration_ms = (time.perf_counter() - start) * 1000
    _request_log.info(
        "request",
        extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
            "status": status,
            "duration_ms": round(duration_ms, 2),
        },
    )
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=_settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/healthz")
def healthz():
    """Liveness probe: process is alive."""
    return {"status": "ok"}


@app.get("/ready")
def ready():
    """Readiness probe: Postgres, Redis, MinIO are reachable."""
    all_ok, checks = check_readiness()
    body = {"status": "ok" if all_ok else "not ready", "checks": checks}
    if all_ok:
        return body
    return JSONResponse(status_code=503, content=body)


@app.get("/v1/me")
def read_me(current_user: User = Depends(get_current_user)):
    return {"id": current_user.id, "email": current_user.email}


app.include_router(auth_router)
app.include_router(api_keys_router)
app.include_router(datasets_router)
app.include_router(diffs_router)
app.include_router(eval_runs_router)
app.include_router(ingest_router)
app.include_router(orgs_router)
app.include_router(projects_router)
app.include_router(redteam_router)
app.include_router(replays_router)
app.include_router(governance_router)
app.include_router(suites_router)
app.include_router(traces_router)

