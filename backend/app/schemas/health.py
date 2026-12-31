"""Pydantic schema for the health check endpoint."""

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Schema respons untuk status kesehatan server."""

    status: str = "ok"
    service: str
    version: str
