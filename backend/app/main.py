"""FastAPI application entrypoint for NetLab Backend."""

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import (
    APP_DESCRIPTION,
    APP_TITLE,
    APP_VERSION,
    get_cors_origins,
)
from app.core.exceptions import (
    NetworkToolError,
    network_tool_error_handler,
    unhandled_exception_handler,
    validation_error_handler,
)
from app.routers.health import router as health_router
from app.routers.utils import router as utils_router


def create_app() -> FastAPI:
    """Membangun dan mengonfigurasi instance FastAPI."""
    application = FastAPI(
        title=APP_TITLE,
        description=APP_DESCRIPTION,
        version=APP_VERSION,
    )

    # Konfigurasi CORS agar frontend Vite lokal dan domain produksi (Vercel) dapat mengakses API
    application.add_middleware(
        CORSMiddleware,
        allow_origins=get_cors_origins(),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    application.add_exception_handler(NetworkToolError, network_tool_error_handler)
    application.add_exception_handler(RequestValidationError, validation_error_handler)
    application.add_exception_handler(Exception, unhandled_exception_handler)

    application.include_router(health_router)
    application.include_router(utils_router)
    return application


app = create_app()
