"""Custom application exceptions and structured error responses."""

from fastapi import Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class NetworkToolError(Exception):
    """Error terkontrol dari eksekusi utilitas jaringan."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        detail: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.detail = detail


def _error_payload(code: str, message: str, detail: str | None = None) -> dict:
    """Bangun payload JSON error seragam sesuai PRD Section 4.2."""
    return {
        "error": {
            "code": code,
            "message": message,
            "detail": detail,
        }
    }


async def network_tool_error_handler(
    _request: Request,
    exc: NetworkToolError,
) -> JSONResponse:
    """Mengembalikan JSON error terkontrol untuk error jaringan/timeout."""
    return JSONResponse(
        status_code=exc.status_code,
        content=_error_payload(exc.code, exc.message, exc.detail),
    )


async def validation_error_handler(
    _request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    """Menyeragamkan error validasi Pydantic (422) ke format error PRD."""
    errors = exc.errors()
    first = errors[0] if errors else {}
    loc = first.get("loc", ())
    field = str(loc[-1]) if loc else "request"
    raw_msg = str(first.get("msg", "Input tidak valid."))
    clean_msg = raw_msg.removeprefix("Value error, ")

    code_map = {
        "host": "INVALID_HOST",
        "domain": "INVALID_DOMAIN",
        "port": "INVALID_PORT",
        "count": "INVALID_COUNT",
        "record_type": "INVALID_RECORD_TYPE",
        "timeout_sec": "INVALID_TIMEOUT",
    }
    error_code = code_map.get(field, "VALIDATION_ERROR")

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content=_error_payload(
            code=error_code,
            message=clean_msg,
            detail=f"Validasi gagal pada field '{field}': {clean_msg}",
        ),
    )


async def unhandled_exception_handler(
    _request: Request,
    _exc: Exception,
) -> JSONResponse:
    """Fallback aman jika terjadi error tak terduga tanpa membocorkan stack trace."""
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=_error_payload(
            code="INTERNAL_SERVER_ERROR",
            message="Terjadi kesalahan internal pada server.",
            detail=None,
        ),
    )
