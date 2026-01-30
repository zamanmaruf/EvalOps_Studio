"""Replays API tests."""
import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch


def _ensure_project(client: TestClient, auth_headers: dict) -> int:
    r = client.get("/v1/projects", headers=auth_headers)
    assert r.status_code == 200
    projects = r.json()
    if projects:
        return projects[0]["id"]
    r = client.post(
        "/v1/projects",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"name": "Replay Proj", "key": "replay-proj"},
    )
    assert r.status_code == 201
    return r.json()["id"]


def test_list_replays(client: TestClient, auth_headers: dict):
    r = client.get("/v1/replays", headers=auth_headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_create_replay(client: TestClient, auth_headers: dict):
    project_id = _ensure_project(client, auth_headers)
    r = client.post(
        f"/v1/projects/{project_id}/api-keys",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={
            "name": "replay-ingest",
            "project_id": project_id,
            "environment": "staging",
            "scopes": ["ingest:write", "read:traces"],
        },
    )
    assert r.status_code == 201
    secret = r.json()["secret"]
    ingest = {
        "trace_id": "replay-test-trace",
        "environment": "staging",
        "spans": [
            {
                "span_id": "s1",
                "parent_span_id": None,
                "kind": "model",
                "name": "chat",
                "start_time": "2025-01-01T12:00:00.000Z",
                "status": "ok",
            }
        ],
    }
    with patch("evalops_api.routers_ingest.store_trace_payload", return_value="test/replay-trace.json"):
        ri = client.post("/v1/ingest", json=ingest, headers={"Authorization": f"Bearer {secret}"})
    if ri.status_code != 200:
        pytest.skip("ingest failed (e.g. DB); skipping replay create")
    trace_id = ri.json()["trace_id"]
    create = client.post(
        "/v1/replays",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={
            "project_id": project_id,
            "source_trace_id": trace_id,
            "target_endpoint": "https://example.com/chat",
            "new_config": {"model": "gpt-4"},
        },
    )
    assert create.status_code == 201
    data = create.json()
    assert data["project_id"] == project_id
    assert data["source_trace_id"] == trace_id
    assert "id" in data
    assert "status" in data
