"""Ingest API smoke tests."""
from unittest.mock import patch

from fastapi.testclient import TestClient


def test_ingest_smoke(client: TestClient, auth_headers: dict):
    r = client.get("/v1/projects", headers=auth_headers)
    assert r.status_code == 200
    projects = r.json()
    if not projects:
        r = client.post(
            "/v1/projects",
            headers={**auth_headers, "Content-Type": "application/json"},
            json={"name": "Ingest Proj", "key": "ingest-proj"},
        )
        assert r.status_code == 201
        project_id = r.json()["id"]
    else:
        project_id = projects[0]["id"]
    r = client.post(
        f"/v1/projects/{project_id}/api-keys",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={
            "name": "ingest-smoke",
            "project_id": project_id,
            "environment": "staging",
            "scopes": ["ingest:write", "read:traces"],
        },
    )
    assert r.status_code == 201
    secret = r.json()["secret"]
    payload = {
        "trace_id": "ingest-smoke-trace",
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
    with patch("evalops_api.routers_ingest.store_trace_payload", return_value="test/ingest-trace.json"):
        ri = client.post("/v1/ingest", json=payload, headers={"Authorization": f"Bearer {secret}"})
    assert ri.status_code == 200
    data = ri.json()
    assert "trace_id" in data
    assert data["span_count"] == 1
    assert data.get("created") is True
