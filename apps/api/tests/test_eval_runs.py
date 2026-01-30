"""Eval runs API tests."""
from fastapi.testclient import TestClient


def _project_id(client: TestClient, auth_headers: dict) -> int:
    r = client.get("/v1/projects", headers=auth_headers)
    assert r.status_code == 200
    projects = r.json()
    assert projects
    return projects[0]["id"]


def _suite_id(client: TestClient, auth_headers: dict) -> int:
    pid = _project_id(client, auth_headers)
    r = client.post(
        "/v1/suites",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={
            "name": "Eval Runs Test Suite",
            "project_id": pid,
            "config": {"dataset_version_ids": [1], "metrics": [{"name": "required_fields", "weight": 1.0, "threshold": 0.8}]},
        },
    )
    assert r.status_code == 201
    return r.json()["id"]


def test_list_eval_runs(client: TestClient, auth_headers: dict):
    r = client.get("/v1/eval-runs", headers=auth_headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_get_eval_run(client: TestClient, auth_headers: dict):
    sid = _suite_id(client, auth_headers)
    create = client.post(
        f"/v1/suites/{sid}/runs",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"suite_id": sid, "target": "baseline"},
    )
    assert create.status_code == 201
    run_id = create.json()["id"]
    r = client.get(f"/v1/eval-runs/{run_id}", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["id"] == run_id
    assert r.json()["suite_id"] == sid


def test_create_eval_run(client: TestClient, auth_headers: dict):
    sid = _suite_id(client, auth_headers)
    r = client.post(
        f"/v1/suites/{sid}/runs",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"suite_id": sid, "target": "candidate"},
    )
    assert r.status_code == 201
    data = r.json()
    assert data["suite_id"] == sid
    assert data["target"] == "candidate"
    assert "id" in data
    assert "status" in data
