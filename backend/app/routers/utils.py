"""Network utility routes for Module 3 (Ping, DNS Lookup, Port Check)."""

from fastapi import APIRouter

from app.schemas.utils import (
    DnsLookupRequest,
    DnsLookupResponse,
    PingRequest,
    PingResponse,
    PortCheckRequest,
    PortCheckResponse,
)
from app.services.network import (
    execute_dns_lookup,
    execute_ping,
    execute_port_check,
)

router = APIRouter(prefix="/api/utils", tags=["Network Utilities"])


@router.post(
    "/ping",
    response_model=PingResponse,
    summary="Jalankan Ping nyata ke host atau IP",
)
def ping_host(payload: PingRequest) -> PingResponse:
    """Menjalankan ICMP ping (1-5 paket) secara aman tanpa shell=True."""
    return execute_ping(host=payload.host, count=payload.count)


@router.post(
    "/dns",
    response_model=DnsLookupResponse,
    summary="Jalankan DNS Lookup untuk suatu domain",
)
def dns_lookup(payload: DnsLookupRequest) -> DnsLookupResponse:
    """Melakukan query DNS record (A, AAAA, MX, TXT, NS) terhadap domain."""
    return execute_dns_lookup(domain=payload.domain, record_type=payload.record_type)


@router.post(
    "/port-check",
    response_model=PortCheckResponse,
    summary="Cek status satu port TCP pada host",
)
def port_check(payload: PortCheckRequest) -> PortCheckResponse:
    """Mengecek apakah port TCP tertentu berstatus OPEN, CLOSED, atau TIMEOUT."""
    return execute_port_check(
        host=payload.host,
        port=payload.port,
        timeout_sec=payload.timeout_sec,
    )
