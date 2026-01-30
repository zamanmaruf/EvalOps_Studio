"""Diffs API tests."""
import pytest
from fastapi.testclient import TestClient


def test_list_diffs(client: TestClient, auth_headers: dict):
    r = client.get("/v1/diffs", headers=auth_headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_create_diff_requires_two_runs(client: TestClient, auth_headers: dict):
    r = client.post(
        "/v1/diffs",
        headers={**auth_headers, "Content-Type": "application/json"},
        json={"baseline_eval_run_id": 1, "candidate_eval_run_id": 2},
    )
    # 404 if runs don't exist, 201 if they do
    assert r.status_code in (201, 404)
