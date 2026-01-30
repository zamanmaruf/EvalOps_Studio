"""Suites API tests."""
from fastapi.testclient import TestClient


def _project_id(client: TestClient, auth_headers: dict) -> int:
    r = client.get("/v1/projects", headers=auth_headers)
    assert r.status_code == 200
    projects = r.json()
    assert projects
    return projects[0]["id"]


def test_list_suites(client: TestClient, auth_headers: dict):
    pid = _project_id(client, auth_headers)
    r = client.get("/v1/suites", headers=auth_headers, params={"project_id": pid})
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_get_suite(client: TestClient, auth_headers: dict):
    pid = _project_id(client, auth_headers)
    create = client.post(
        "/v1/suites",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={
            "name": "Suite Get Test",
            "project_id": pid,
            "config": {"dataset_version_ids": [1], "metrics": [{"name": "required_fields", "weight": 1.0, "threshold": 0.8}]},
        },
    )
    assert create.status_code == 201
    sid = create.json()["id"]
    r = client.get(f"/v1/suites/{sid}", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["name"] == "Suite Get Test"


def test_patch_suite(client: TestClient, auth_headers: dict):
    pid = _project_id(client, auth_headers)
    create = client.post(
        "/v1/suites",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={
            "name": "Suite Patch Test",
            "project_id": pid,
            "config": {"dataset_version_ids": [1], "metrics": [{"name": "required_fields", "weight": 1.0, "threshold": 0.8}]},
        },
    )
    assert create.status_code == 201
    sid = create.json()["id"]
    r = client.patch(
        f"/v1/suites/{sid}",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"name": "Suite Patched"},
    )
    assert r.status_code == 200
    assert r.json()["name"] == "Suite Patched"
