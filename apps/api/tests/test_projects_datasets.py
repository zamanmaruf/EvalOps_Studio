"""Projects and datasets API tests."""
import pytest
from fastapi.testclient import TestClient


def test_list_projects(client: TestClient, auth_headers: dict):
    r = client.get("/v1/projects", headers=auth_headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_create_project(client: TestClient, auth_headers: dict):
    r = client.post(
        "/v1/projects",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"name": "Test Project", "key": "test-proj"},
    )
    assert r.status_code == 201
    data = r.json()
    assert data["name"] == "Test Project"
    assert data["key"] == "test-proj"
    assert "id" in data


def test_list_datasets(client: TestClient, auth_headers: dict):
    # Ensure we have a project
    pr = client.post(
        "/v1/projects",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"name": "DS Project", "key": "ds-proj"},
    )
    if pr.status_code != 201:
        pr = client.get("/v1/projects", headers=auth_headers)
        assert pr.status_code == 200
        projects = pr.json()
        assert projects, "need at least one project"
        project_id = projects[0]["id"]
    else:
        project_id = pr.json()["id"]
    r = client.get(f"/v1/datasets?project_id={project_id}", headers=auth_headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_create_dataset(client: TestClient, auth_headers: dict):
    pr = client.get("/v1/projects", headers=auth_headers)
    assert pr.status_code == 200
    projects = pr.json()
    assert projects, "need at least one project"
    project_id = projects[0]["id"]
    r = client.post(
        "/v1/datasets",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"name": "Test DS", "project_id": project_id, "description": "Desc"},
    )
    assert r.status_code == 201
    data = r.json()
    assert data["name"] == "Test DS"
    assert data["project_id"] == project_id
