"""Tests for health check endpoint and CORS configuration."""

import pytest
from fastapi.testclient import TestClient

from app.main import app, create_app

client = TestClient(app)


def test_health_check_returns_ok() -> None:
    """GET /api/health harus mengembalikan status ok dan metadata service."""
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "netlab-backend",
        "version": "1.0.0",
    }


def test_cors_allows_vite_frontend_origin() -> None:
    """Origin Vite (localhost:5173) harus diizinkan oleh CORS middleware."""
    response = client.get(
        "/api/health",
        headers={"Origin": "http://localhost:5173"},
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_blocks_unlisted_origin() -> None:
    """Origin yang tidak terdaftar tidak boleh mendapat header allow-origin."""
    response = client.get(
        "/api/health",
        headers={"Origin": "https://evil.example.com"},
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") is None


def test_cors_reads_comma_separated_env_and_strips_trailing_slash(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """CORS_ORIGINS dari environment variable harus diparsing dan dibersihkan."""
    monkeypatch.setenv(
        "CORS_ORIGINS",
        "https://netlab.vercel.app/, http://localhost:5173 ",
    )
    custom_client = TestClient(create_app())

    resp_prod = custom_client.get(
        "/api/health",
        headers={"Origin": "https://netlab.vercel.app"},
    )
    assert resp_prod.status_code == 200
    assert resp_prod.headers.get("access-control-allow-origin") == "https://netlab.vercel.app"

    resp_local = custom_client.get(
        "/api/health",
        headers={"Origin": "http://localhost:5173"},
    )
    assert resp_local.status_code == 200
    assert resp_local.headers.get("access-control-allow-origin") == "http://localhost:5173"
