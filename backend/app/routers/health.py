"""Health check router."""

from fastapi import APIRouter

from app.core.config import APP_VERSION, SERVICE_NAME
from app.schemas.health import HealthResponse

router = APIRouter(prefix="/api", tags=["Health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Cek status server backend",
)
async def get_health() -> HealthResponse:
    """Mengembalikan status hidup server backend untuk Modul 3."""
    return HealthResponse(
        status="ok",
        service=SERVICE_NAME,
        version=APP_VERSION,
    )
