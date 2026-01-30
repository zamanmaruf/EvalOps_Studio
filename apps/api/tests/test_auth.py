"""Auth API tests."""
import pytest
from fastapi.testclient import TestClient


def test_register(client: TestClient):
    r = client.post(
        "/v1/auth/register",
        json={
            "email": "auth_test@evalops.local",
            "password": "secret123",
            "full_name": "Auth Test",
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert "id" in data
    assert data.get("email") == "auth_test@evalops.local"
    assert "password" not in str(data)


def test_login(client: TestClient):
    client.post(
        "/v1/auth/register",
        json={"email": "login_test@evalops.local", "password": "secret123", "full_name": "Login Test"},
    )
    r = client.post(
        "/v1/auth/login",
        json={"email": "login_test@evalops.local", "password": "secret123"},
    )
    assert r.status_code == 200
    data = r.json()
    assert "access_token" in data
    assert data.get("token_type") == "bearer"


def test_me_unauthorized(client: TestClient):
    r = client.get("/v1/me")
    assert r.status_code == 401


def test_me_authorized(client: TestClient, auth_headers: dict):
    r = client.get("/v1/me", headers=auth_headers)
    assert r.status_code == 200
    data = r.json()
    assert "id" in data
    assert "email" in data


def test_logout(client: TestClient, auth_headers: dict):
    r = client.post("/v1/auth/logout", headers=auth_headers)
    assert r.status_code == 200
