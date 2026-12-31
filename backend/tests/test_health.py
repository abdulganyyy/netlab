"""Tests for health check endpoint and CORS configuration."""

from fastapi.testclient import TestClient

from app.main import app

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
