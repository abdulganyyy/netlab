"""Network execution service for real Ping and DNS lookup."""

import ipaddress
import platform
import re
import socket
import subprocess
import time

import dns.exception
import dns.resolver

from app.core.config import (
    DNS_TIMEOUT_SEC,
    PING_PER_PACKET_TIMEOUT_MS,
    PING_TOTAL_TIMEOUT_SEC,
    is_private_targets_blocked,
)
from app.core.exceptions import NetworkToolError
from app.schemas.utils import (
    DnsLookupResponse,
    DnsRecordItem,
    DnsRecordType,
    PingLogItem,
    PingResponse,
    PortCheckResponse,
    PortStatus,
    RttStats,
)

_COMMON_PORT_HINTS: dict[int, str] = {
    21: "FTP",
    22: "SSH",
    23: "Telnet",
    25: "SMTP",
    53: "DNS",
    80: "HTTP",
    110: "POP3",
    143: "IMAP",
    443: "HTTPS",
    3306: "MySQL",
    5432: "PostgreSQL",
    6379: "Redis",
    8000: "HTTP-Alt",
    8080: "HTTP-Proxy",
}

# Regex parser untuk output ping Windows & POSIX (Linux/macOS)
_WIN_REPLY_RE = re.compile(
    r"Reply from .+?:\s+.*?time([<=])([\d.]+)\s*ms(?:\s+TTL=(\d+))?",
    re.IGNORECASE,
)
_WIN_TIMEOUT_RE = re.compile(r"Request timed out", re.IGNORECASE)
_WIN_STATS_RE = re.compile(
    r"Sent\s*=\s*(\d+),\s*Received\s*=\s*(\d+),\s*Lost\s*=\s*(\d+)\s*\((\d+)%\s*loss\)",
    re.IGNORECASE,
)
_WIN_RTT_RE = re.compile(
    r"Minimum\s*=\s*(\d+)ms,\s*Maximum\s*=\s*(\d+)ms,\s*Average\s*=\s*(\d+)ms",
    re.IGNORECASE,
)

_POSIX_REPLY_RE = re.compile(
    r"icmp_seq=(\d+)\s+ttl=(\d+)\s+time=([\d.]+)\s*ms",
    re.IGNORECASE,
)
_POSIX_TIMEOUT_RE = re.compile(r"Request timeout for icmp_seq\s+(\d+)", re.IGNORECASE)
_POSIX_STATS_RE = re.compile(
    r"(\d+)\s+packets transmitted,\s+(\d+)\s+(?:packets\s+)?received,\s+([\d.]+)%\s+packet loss",
    re.IGNORECASE,
)
_POSIX_RTT_RE = re.compile(
    r"(?:rtt|round-trip)\s+min/avg/max(?:/\w+)?\s*=\s*([\d.]+)/([\d.]+)/([\d.]+)",
    re.IGNORECASE,
)


def _ensure_public_ip_if_blocked(ip_str: str) -> None:
    """Blokir target IP non-publik saat mode keamanan server publik aktif (anti-SSRF)."""
    if not is_private_targets_blocked():
        return
    try:
        ip_obj = ipaddress.ip_address(ip_str)
    except ValueError:
        return
    if not ip_obj.is_global:
        raise NetworkToolError(
            status_code=403,
            code="PRIVATE_TARGET_BLOCKED",
            message="Target alamat IP privat atau lokal tidak diizinkan di server publik.",
            detail=f"Alamat {ip_str} diblokir oleh kebijakan keamanan SSRF.",
        )


def _resolve_host_ip(host: str) -> str:
    """Resolve hostname ke IP sebelum ping agar error host tidak dikenal cepat terdeteksi."""
    try:
        addr_info = socket.getaddrinfo(host, None)
        resolved_ip = str(addr_info[0][4][0])
    except socket.gaierror as exc:
        raise NetworkToolError(
            status_code=400,
            code="HOST_RESOLUTION_FAILED",
            message=f"Host '{host}' tidak dapat di-resolve.",
            detail="Pastikan nama domain atau alamat IP tujuan valid dan dapat dijangkau.",
        ) from exc

    _ensure_public_ip_if_blocked(resolved_ip)
    return resolved_ip


def _build_ping_command(host: str, count: int) -> tuple[list[str], bool]:
    """Bangun argumen perintah ping sesuai OS tanpa shell=True."""
    system = platform.system()
    if system == "Windows":
        return (
            ["ping", "-n", str(count), "-w", str(PING_PER_PACKET_TIMEOUT_MS), host],
            True,
        )

    timeout_flag = (
        str(PING_PER_PACKET_TIMEOUT_MS)
        if system == "Darwin"
        else str(max(1, PING_PER_PACKET_TIMEOUT_MS // 1000))
    )
    return (["ping", "-c", str(count), "-W", timeout_flag, host], False)


def _parse_ping_output(
    stdout: str,
    host: str,
    resolved_ip: str,
    count: int,
    is_windows: bool,
) -> PingResponse:
    """Parse stdout ping lintas OS menjadi struktur PingResponse yang seragam."""
    logs: list[PingLogItem] = []
    seq_counter = 0

    for line in stdout.splitlines():
        if is_windows:
            reply_match = _WIN_REPLY_RE.search(line)
            if reply_match:
                seq_counter += 1
                op, time_str, ttl_str = reply_match.groups()
                time_ms = 0.5 if op == "<" else float(time_str)
                ttl = int(ttl_str) if ttl_str is not None else None
                logs.append(
                    PingLogItem(seq=seq_counter, ttl=ttl, time_ms=time_ms, status="reply")
                )
                continue
            if _WIN_TIMEOUT_RE.search(line):
                seq_counter += 1
                logs.append(PingLogItem(seq=seq_counter, status="timeout"))
        else:
            reply_match = _POSIX_REPLY_RE.search(line)
            if reply_match:
                seq_str, ttl_str, time_str = reply_match.groups()
                logs.append(
                    PingLogItem(
                        seq=int(seq_str),
                        ttl=int(ttl_str),
                        time_ms=float(time_str),
                        status="reply",
                    )
                )
                continue
            timeout_match = _POSIX_TIMEOUT_RE.search(line)
            if timeout_match:
                logs.append(PingLogItem(seq=int(timeout_match.group(1)), status="timeout"))

    stats_match = (_WIN_STATS_RE if is_windows else _POSIX_STATS_RE).search(stdout)
    if stats_match:
        transmitted = int(stats_match.group(1))
        received = int(stats_match.group(2))
        loss_pct = float(stats_match.group(4 if is_windows else 3))
    else:
        transmitted = count
        received = sum(1 for item in logs if item.status == "reply")
        loss_pct = round(((transmitted - received) / transmitted) * 100, 1)

    rtt_match = (_WIN_RTT_RE if is_windows else _POSIX_RTT_RE).search(stdout)
    rtt_stats: RttStats | None = None
    if rtt_match:
        if is_windows:
            rtt_stats = RttStats(
                min=float(rtt_match.group(1)),
                max=float(rtt_match.group(2)),
                avg=float(rtt_match.group(3)),
            )
        else:
            rtt_stats = RttStats(
                min=float(rtt_match.group(1)),
                avg=float(rtt_match.group(2)),
                max=float(rtt_match.group(3)),
            )
    else:
        reply_times = [item.time_ms for item in logs if item.time_ms is not None]
        if reply_times:
            rtt_stats = RttStats(
                min=round(min(reply_times), 2),
                avg=round(sum(reply_times) / len(reply_times), 2),
                max=round(max(reply_times), 2),
            )

    return PingResponse(
        host=host,
        resolved_ip=resolved_ip,
        packets_transmitted=transmitted,
        packets_received=received,
        packet_loss_percent=loss_pct,
        rtt_ms=rtt_stats,
        logs=logs,
    )


def execute_ping(host: str, count: int) -> PingResponse:
    """Jalankan ping nyata secara aman menggunakan subprocess tanpa shell=True."""
    resolved_ip = _resolve_host_ip(host)
    cmd, is_windows = _build_ping_command(host, count)

    try:
        completed = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=PING_TOTAL_TIMEOUT_SEC,
            shell=False,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise NetworkToolError(
            status_code=504,
            code="PING_TIMEOUT",
            message="Proses ping melebihi batas waktu maksimal.",
            detail=f"Operasi dihentikan setelah {PING_TOTAL_TIMEOUT_SEC} detik.",
        ) from exc
    except FileNotFoundError as exc:
        raise NetworkToolError(
            status_code=500,
            code="PING_UNAVAILABLE",
            message="Utilitas ping tidak ditemukan di sistem operasi.",
            detail=str(exc),
        ) from exc

    output = completed.stdout or completed.stderr or ""
    return _parse_ping_output(
        stdout=output,
        host=host,
        resolved_ip=resolved_ip,
        count=count,
        is_windows=is_windows,
    )


def _format_dns_rdata(rdata: object, record_type: DnsRecordType) -> str:
    """Format nilai record DNS dari dnspython agar mudah dibaca di JSON."""
    if record_type in ("A", "AAAA"):
        return str(rdata.address)
    if record_type == "MX":
        exchange = rdata.exchange.to_text().rstrip(".")
        return f"{rdata.preference} {exchange}"
    if record_type == "TXT":
        return " ".join(
            part.decode("utf-8", errors="replace") for part in rdata.strings
        )
    if record_type == "NS":
        return str(rdata.target.to_text().rstrip("."))
    return str(rdata)


def execute_dns_lookup(domain: str, record_type: DnsRecordType) -> DnsLookupResponse:
    """Jalankan DNS lookup menggunakan dnspython dengan timeout ketat."""
    resolver = dns.resolver.Resolver()
    resolver.timeout = DNS_TIMEOUT_SEC
    resolver.lifetime = DNS_TIMEOUT_SEC

    start_time = time.perf_counter()
    try:
        answers = resolver.resolve(domain, record_type)
    except dns.resolver.NXDOMAIN as exc:
        raise NetworkToolError(
            status_code=404,
            code="DNS_NXDOMAIN",
            message=f"Domain '{domain}' tidak ditemukan (NXDOMAIN).",
            detail="Periksa kembali nama domain yang Anda masukkan.",
        ) from exc
    except dns.resolver.NoAnswer:
        elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
        return DnsLookupResponse(
            domain=domain,
            record_type=record_type,
            records=[],
            query_time_ms=elapsed_ms,
        )
    except dns.resolver.NoNameservers as exc:
        raise NetworkToolError(
            status_code=502,
            code="DNS_NO_NAMESERVERS",
            message="Nameserver gagal menjawab permintaan DNS.",
            detail="Coba beberapa saat lagi atau periksa koneksi internet.",
        ) from exc
    except dns.exception.Timeout as exc:
        raise NetworkToolError(
            status_code=504,
            code="DNS_TIMEOUT",
            message="Permintaan DNS lookup melebihi batas waktu.",
            detail=f"Timeout setelah {DNS_TIMEOUT_SEC} detik.",
        ) from exc

    elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
    ttl = answers.rrset.ttl if answers.rrset is not None else None
    records = [
        DnsRecordItem(value=_format_dns_rdata(rdata, record_type), ttl=ttl)
        for rdata in answers
    ]

    return DnsLookupResponse(
        domain=domain,
        record_type=record_type,
        records=records,
        query_time_ms=elapsed_ms,
    )


def _get_service_hint(port: int) -> str | None:
    """Ambil nama layanan umum dari port TCP jika diketahui."""
    if port in _COMMON_PORT_HINTS:
        return _COMMON_PORT_HINTS[port]
    try:
        return socket.getservbyport(port, "tcp").upper()
    except OSError:
        return None


def execute_port_check(
    host: str,
    port: int,
    timeout_sec: float,
) -> PortCheckResponse:
    """Cek apakah satu port TCP pada host berstatus OPEN, CLOSED, atau TIMEOUT."""
    try:
        candidates = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise NetworkToolError(
            status_code=400,
            code="HOST_RESOLUTION_FAILED",
            message=f"Host '{host}' tidak dapat di-resolve.",
            detail="Pastikan nama domain atau alamat IP tujuan valid.",
        ) from exc

    deadline = time.perf_counter() + timeout_sec
    first_resolved_ip = str(candidates[0][4][0])
    fallback_status: PortStatus | None = None

    for family, socktype, proto, _canonname, sockaddr in candidates:
        resolved_ip = str(sockaddr[0])
        _ensure_public_ip_if_blocked(resolved_ip)

        remaining = deadline - time.perf_counter()
        if remaining <= 0:
            break

        start_time = time.perf_counter()
        try:
            with socket.socket(family, socktype, proto) as sock:
                sock.settimeout(remaining)
                sock.connect(sockaddr)
                latency_ms = round((time.perf_counter() - start_time) * 1000, 2)
                return PortCheckResponse(
                    host=host,
                    resolved_ip=resolved_ip,
                    port=port,
                    status="OPEN",
                    latency_ms=latency_ms,
                    service_hint=_get_service_hint(port),
                )
        except TimeoutError:
            if fallback_status is None:
                fallback_status = "TIMEOUT"
        except OSError:
            if fallback_status is None:
                fallback_status = "CLOSED"

    return PortCheckResponse(
        host=host,
        resolved_ip=first_resolved_ip,
        port=port,
        status=fallback_status or "TIMEOUT",
        latency_ms=None,
        service_hint=_get_service_hint(port),
    )
