"""Pydantic schemas and strict network input validators."""

import ipaddress
import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.core.config import (
    PING_DEFAULT_COUNT,
    PING_MAX_COUNT,
    PING_MIN_COUNT,
    PORT_CHECK_DEFAULT_TIMEOUT_SEC,
    PORT_CHECK_MAX_TIMEOUT_SEC,
    PORT_CHECK_MIN_TIMEOUT_SEC,
    PORT_MAX,
    PORT_MIN,
)

# Label hostname RFC 1123: alfanumerik, boleh ada '-' di tengah, 1-63 karakter
_HOSTNAME_LABEL_RE = re.compile(r"^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$")

DnsRecordType = Literal["A", "AAAA", "MX", "TXT", "NS"]


def validate_host_or_ip(raw_value: str) -> str:
    """Validasi ketat agar input hanya berupa IPv4/IPv6 atau hostname RFC-compliant."""
    value = raw_value.strip()
    if not value:
        raise ValueError("Host tidak boleh kosong.")
    if len(value) > 253:
        raise ValueError("Panjang host maksimal 253 karakter.")
    if value.startswith("-"):
        raise ValueError("Host tidak boleh diawali karakter '-'.")

    # Cek jika input merupakan alamat IPv4 atau IPv6 yang valid
    try:
        ip_obj = ipaddress.ip_address(value)
        return str(ip_obj)
    except ValueError:
        pass

    # Jika bukan IP, validasi sebagai hostname
    if value.endswith(".") or value.startswith("."):
        raise ValueError("Format hostname tidak valid.")

    labels = value.split(".")
    if any(not _HOSTNAME_LABEL_RE.match(label) for label in labels):
        raise ValueError(
            "Format host tidak valid. Hanya huruf, angka, titik, dan '-' yang diperbolehkan."
        )

    # Tolak input seperti '999.168.1.1' (TLD tidak boleh seluruhnya angka)
    if labels[-1].isdigit():
        raise ValueError("Alamat IP atau hostname tidak valid.")

    return value.lower()


def validate_domain_name(raw_value: str) -> str:
    """Validasi nama domain untuk DNS lookup (menolak alamat IP mentah)."""
    cleaned = validate_host_or_ip(raw_value)
    try:
        ipaddress.ip_address(cleaned)
    except ValueError:
        return cleaned
    raise ValueError("Masukkan nama domain (misal example.com), bukan alamat IP.")


class PingRequest(BaseModel):
    """Schema request untuk endpoint POST /api/utils/ping."""

    host: str = Field(..., description="Alamat IP atau hostname tujuan.")
    count: int = Field(
        default=PING_DEFAULT_COUNT,
        ge=PING_MIN_COUNT,
        le=PING_MAX_COUNT,
        description=f"Jumlah paket ping ({PING_MIN_COUNT}-{PING_MAX_COUNT}).",
    )

    @field_validator("host")
    @classmethod
    def check_host(cls, value: str) -> str:
        """Pastikan host aman dan bebas karakter injeksi."""
        return validate_host_or_ip(value)


class RttStats(BaseModel):
    """Statistik Round-Trip Time (ms)."""

    min: float
    avg: float
    max: float


class PingLogItem(BaseModel):
    """Detail hasil per paket ping."""

    seq: int
    ttl: int | None = None
    time_ms: float | None = None
    status: Literal["reply", "timeout", "error"]


class PingResponse(BaseModel):
    """Schema response untuk endpoint POST /api/utils/ping."""

    host: str
    resolved_ip: str | None = None
    packets_transmitted: int
    packets_received: int
    packet_loss_percent: float
    rtt_ms: RttStats | None = None
    logs: list[PingLogItem]


class DnsLookupRequest(BaseModel):
    """Schema request untuk endpoint POST /api/utils/dns."""

    domain: str = Field(..., description="Nama domain yang akan di-lookup.")
    record_type: DnsRecordType = Field(
        default="A",
        description="Tipe DNS record: A, AAAA, MX, TXT, atau NS.",
    )

    @field_validator("domain")
    @classmethod
    def check_domain(cls, value: str) -> str:
        """Validasi domain agar valid secara sintaks dan aman."""
        return validate_domain_name(value)

    @field_validator("record_type", mode="before")
    @classmethod
    def normalize_record_type(cls, value: object) -> object:
        """Normalisasi tipe record ke huruf kapital sebelum validasi Literal."""
        if isinstance(value, str):
            return value.strip().upper()
        return value


class DnsRecordItem(BaseModel):
    """Satu baris hasil record DNS."""

    value: str
    ttl: int | None = None


class DnsLookupResponse(BaseModel):
    """Schema response untuk endpoint POST /api/utils/dns."""

    domain: str
    record_type: DnsRecordType
    records: list[DnsRecordItem]
    query_time_ms: float


PortStatus = Literal["OPEN", "CLOSED", "TIMEOUT"]


class PortCheckRequest(BaseModel):
    """Schema request untuk endpoint POST /api/utils/port-check."""

    host: str = Field(..., description="Alamat IP atau hostname tujuan.")
    port: int = Field(
        ...,
        ge=PORT_MIN,
        le=PORT_MAX,
        description=f"Nomor port TCP ({PORT_MIN}-{PORT_MAX}).",
    )
    timeout_sec: float = Field(
        default=PORT_CHECK_DEFAULT_TIMEOUT_SEC,
        ge=PORT_CHECK_MIN_TIMEOUT_SEC,
        le=PORT_CHECK_MAX_TIMEOUT_SEC,
        description=(
            f"Batas timeout koneksi TCP dalam detik "
            f"({PORT_CHECK_MIN_TIMEOUT_SEC}-{PORT_CHECK_MAX_TIMEOUT_SEC})."
        ),
    )

    @field_validator("host")
    @classmethod
    def check_host(cls, value: str) -> str:
        """Pastikan host aman dan bebas karakter injeksi."""
        return validate_host_or_ip(value)


class PortCheckResponse(BaseModel):
    """Schema response untuk endpoint POST /api/utils/port-check."""

    host: str
    resolved_ip: str
    port: int
    status: PortStatus
    latency_ms: float | None = None
    service_hint: str | None = None
