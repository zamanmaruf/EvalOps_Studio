"""
Pytest configuration and fixtures for EvalOps API tests.

Uses TEST_DATABASE_URL or POSTGRES_* env vars. Default test DB: evalops_test.
Create it with: createdb evalops_test
"""
import os
import sys

import pytest
from fastapi.testclient import TestClient

# Ensure api dir is on path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


def _test_db_url() -> str:
    url = os.getenv("TEST_DATABASE_URL")
    if url:
        return url
    h = os.getenv("POSTGRES_HOST", "localhost")
    u = os.getenv("POSTGRES_USER", "evalops")
    p = os.getenv("POSTGRES_PASSWORD", "evalops_password")
    d = os.getenv("POSTGRES_DB", "evalops")
    base = d if d else "evalops"
    return f"postgresql+psycopg2://{u}:{p}@{h}:5432/{base}_test"


@pytest.fixture(scope="session")
def test_db_url():
    return _test_db_url()


@pytest.fixture(scope="session")
def app(test_db_url):
    os.environ["DATABASE_URL"] = test_db_url
    from evalops_api.main import app as _app
    return _app


@pytest.fixture
def client(app):
    return TestClient(app)


@pytest.fixture
def auth_headers(client):
    """Register, login, return Authorization headers."""
    r = client.post(
        "/v1/auth/register",
        json={
            "email": "test@evalops.local",
            "password": "testpass123",
            "full_name": "Test User",
        },
    )
    if r.status_code != 200:
        r = client.post(
            "/v1/auth/login",
            json={"email": "test@evalops.local", "password": "testpass123"},
        )
    assert r.status_code == 200
    data = r.json()
    token = data.get("access_token")
    assert token
    return {"Authorization": f"Bearer {token}"}
