"""Red-team API tests."""
import pytest
from fastapi.testclient import TestClient


def test_list_redteam_templates(client: TestClient, auth_headers: dict):
    r = client.get("/v1/redteam/templates", headers=auth_headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_list_redteam_runs(client: TestClient, auth_headers: dict):
    r = client.get("/v1/redteam/runs", headers=auth_headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_create_redteam_run(client: TestClient, auth_headers: dict):
    pr = client.get("/v1/projects", headers=auth_headers)
    assert pr.status_code == 200
    projects = pr.json()
    if not projects:
        pr = client.post(
            "/v1/projects",
            headers={**auth_headers, "Content-Type": "application/json"},
            json={"name": "Redteam Proj", "key": "redteam-proj"},
        )
        assert pr.status_code == 201
        project_id = pr.json()["id"]
    else:
        project_id = projects[0]["id"]
    r = client.post(
        "/v1/redteam/runs",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={
            "project_id": project_id,
            "environment": "staging",
            "target_endpoint": "https://example.com/chat",
        },
    )
    assert r.status_code == 201
    data = r.json()
    assert data["project_id"] == project_id
    assert data["environment"] == "staging"
    assert "id" in data
    assert "status" in data
