"""Automated tests for Ping, DNS Lookup, Port Check, and security validation."""

import socket
import subprocess
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import dns.exception
import dns.resolver
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.network import _parse_ping_output

client = TestClient(app)


@pytest.mark.parametrize(
    "bad_host",
    [
        "",
        "   ",
        "8.8.8.8; rm -rf /",
        "8.8.8.8 && dir",
        "google.com | whoami",
        "$(whoami).com",
        "-t",
        "-c 4 1.1.1.1",
        "999.168.1.1",
        ".example.com",
        "example.com.",
        "a" * 254,
    ],
)
def test_ping_rejects_invalid_or_injection_hosts(bad_host: str) -> None:
    """Input berbahaya atau invalid pada ping harus ditolak dengan 422 format PRD."""
    response = client.post("/api/utils/ping", json={"host": bad_host, "count": 2})
    assert response.status_code == 422
    body = response.json()
    assert body["error"]["code"] == "INVALID_HOST"
    assert isinstance(body["error"]["message"], str)


@pytest.mark.parametrize("bad_count", [0, -1, 6, 100])
def test_ping_rejects_out_of_range_count(bad_count: int) -> None:
    """Jumlah paket ping di luar rentang 1-5 harus ditolak dengan 422."""
    response = client.post("/api/utils/ping", json={"host": "1.1.1.1", "count": bad_count})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_COUNT"


def test_ping_windows_success_and_never_uses_shell_true() -> None:
    """Endpoint ping memanggil subprocess tanpa shell=True dan mem-parsing output Windows."""
    fake_stdout = (
        "Pinging 1.1.1.1 with 32 bytes of data:\n"
        "Reply from 1.1.1.1: bytes=32 time=12ms TTL=57\n"
        "Reply from 1.1.1.1: bytes=32 time<1ms TTL=57\n\n"
        "Ping statistics for 1.1.1.1:\n"
        "    Packets: Sent = 2, Received = 2, Lost = 0 (0% loss),\n"
        "Approximate round trip times in milli-seconds:\n"
        "    Minimum = 0ms, Maximum = 12ms, Average = 6ms\n"
    )
    fake_proc = SimpleNamespace(stdout=fake_stdout, stderr="", returncode=0)

    with (
        patch("app.services.network.platform.system", return_value="Windows"),
        patch(
            "app.services.network.socket.getaddrinfo",
            return_value=[(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("1.1.1.1", 0))],
        ),
        patch("app.services.network.subprocess.run", return_value=fake_proc) as mock_run,
    ):
        response = client.post("/api/utils/ping", json={"host": "1.1.1.1", "count": 2})

    assert response.status_code == 200
    data = response.json()
    assert data["host"] == "1.1.1.1"
    assert data["resolved_ip"] == "1.1.1.1"
    assert data["packets_transmitted"] == 2
    assert data["packets_received"] == 2
    assert data["packet_loss_percent"] == 0.0
    assert data["rtt_ms"] == {"min": 0.0, "avg": 6.0, "max": 12.0}
    assert data["logs"] == [
        {"seq": 1, "ttl": 57, "time_ms": 12.0, "status": "reply"},
        {"seq": 2, "ttl": 57, "time_ms": 0.5, "status": "reply"},
    ]

    mock_run.assert_called_once()
    call_args, call_kwargs = mock_run.call_args
    assert call_args[0] == ["ping", "-n", "2", "-w", "2000", "1.1.1.1"]
    assert call_kwargs["shell"] is False


def test_parse_ping_output_linux_format() -> None:
    """Parser harus mendukung format output ping Linux/POSIX."""
    linux_stdout = (
        "PING 1.1.1.1 (1.1.1.1) 56(84) bytes of data.\n"
        "64 bytes from 1.1.1.1: icmp_seq=1 ttl=57 time=11.2 ms\n"
        "64 bytes from 1.1.1.1: icmp_seq=2 ttl=57 time=13.4 ms\n\n"
        "--- 1.1.1.1 ping statistics ---\n"
        "2 packets transmitted, 2 received, 0% packet loss, time 1001ms\n"
        "rtt min/avg/max/mdev = 11.200/12.300/13.400/1.100 ms\n"
    )
    parsed = _parse_ping_output(
        stdout=linux_stdout,
        host="1.1.1.1",
        resolved_ip="1.1.1.1",
        count=2,
        is_windows=False,
    )
    assert parsed.packets_transmitted == 2
    assert parsed.packets_received == 2
    assert parsed.packet_loss_percent == 0.0
    assert parsed.rtt_ms is not None
    assert parsed.rtt_ms.min == 11.2
    assert parsed.rtt_ms.avg == 12.3
    assert parsed.rtt_ms.max == 13.4


def test_ping_timeout_returns_504() -> None:
    """Timeout pada subprocess ping harus mengembalikan HTTP 504 dengan kode PING_TIMEOUT."""
    with (
        patch("app.services.network.platform.system", return_value="Windows"),
        patch(
            "app.services.network.socket.getaddrinfo",
            return_value=[(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("1.1.1.1", 0))],
        ),
        patch(
            "app.services.network.subprocess.run",
            side_effect=subprocess.TimeoutExpired(cmd=["ping"], timeout=10),
        ),
    ):
        response = client.post("/api/utils/ping", json={"host": "1.1.1.1", "count": 4})

    assert response.status_code == 504
    assert response.json()["error"]["code"] == "PING_TIMEOUT"


def test_dns_rejects_raw_ip_and_bad_record_type() -> None:
    """DNS lookup harus menolak alamat IP mentah dan tipe record tidak didukung."""
    resp_ip = client.post("/api/utils/dns", json={"domain": "8.8.8.8", "record_type": "A"})
    assert resp_ip.status_code == 422
    assert resp_ip.json()["error"]["code"] == "INVALID_DOMAIN"

    resp_type = client.post(
        "/api/utils/dns", json={"domain": "example.com", "record_type": "ANY"}
    )
    assert resp_type.status_code == 422
    assert resp_type.json()["error"]["code"] == "INVALID_RECORD_TYPE"


def test_dns_lookup_success_and_case_insensitive_record_type() -> None:
    """DNS lookup memformat hasil record dan menormalisasi record_type huruf kecil."""
    fake_rdata = SimpleNamespace(address="93.184.216.34")
    fake_answers = MagicMock()
    fake_answers.rrset = SimpleNamespace(ttl=3600)
    fake_answers.__iter__.return_value = iter([fake_rdata])

    with patch("app.services.network.dns.resolver.Resolver.resolve", return_value=fake_answers):
        response = client.post(
            "/api/utils/dns", json={"domain": "example.com", "record_type": "a"}
        )

    assert response.status_code == 200
    body = response.json()
    assert body["domain"] == "example.com"
    assert body["record_type"] == "A"
    assert body["records"] == [{"value": "93.184.216.34", "ttl": 3600}]
    assert body["query_time_ms"] >= 0


def test_dns_nxdomain_returns_404_not_500() -> None:
    """Domain tidak ditemukan (NXDOMAIN) mengembalikan 404 terstruktur, bukan 500."""
    with patch(
        "app.services.network.dns.resolver.Resolver.resolve",
        side_effect=dns.resolver.NXDOMAIN(),
    ):
        response = client.post(
            "/api/utils/dns", json={"domain": "tidak-ada.example.com", "record_type": "A"}
        )

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "DNS_NXDOMAIN"


def test_dns_no_answer_returns_empty_records() -> None:
    """Domain valid tanpa record tipe tertentu mengembalikan list records kosong."""
    with patch(
        "app.services.network.dns.resolver.Resolver.resolve",
        side_effect=dns.resolver.NoAnswer(),
    ):
        response = client.post(
            "/api/utils/dns", json={"domain": "example.com", "record_type": "MX"}
        )

    assert response.status_code == 200
    assert response.json()["records"] == []


def test_dns_timeout_returns_504() -> None:
    """Timeout DNS mengembalikan HTTP 504 dengan kode DNS_TIMEOUT."""
    with patch(
        "app.services.network.dns.resolver.Resolver.resolve",
        side_effect=dns.exception.Timeout(),
    ):
        response = client.post(
            "/api/utils/dns", json={"domain": "example.com", "record_type": "A"}
        )

    assert response.status_code == 504
    assert response.json()["error"]["code"] == "DNS_TIMEOUT"


@pytest.mark.parametrize("bad_port", [0, -5, 65536, 99999])
def test_port_check_rejects_invalid_port(bad_port: int) -> None:
    """Port di luar rentang 1-65535 harus ditolak dengan status 422."""
    response = client.post(
        "/api/utils/port-check",
        json={"host": "127.0.0.1", "port": bad_port},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_PORT"


def test_port_check_open_against_local_ephemeral_socket() -> None:
    """Port yang sedang listening di localhost harus terdeteksi OPEN."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server_sock:
        server_sock.bind(("127.0.0.1", 0))
        server_sock.listen(1)
        open_port = server_sock.getsockname()[1]

        response = client.post(
            "/api/utils/port-check",
            json={"host": "127.0.0.1", "port": open_port, "timeout_sec": 2},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["host"] == "127.0.0.1"
    assert body["resolved_ip"] == "127.0.0.1"
    assert body["port"] == open_port
    assert body["status"] == "OPEN"
    assert isinstance(body["latency_ms"], float)


def test_port_check_closed_and_timeout_states() -> None:
    """Port check mengembalikan CLOSED saat connection refused dan TIMEOUT saat timeout."""
    mock_socket_cls = MagicMock()
    mock_sock = mock_socket_cls.return_value.__enter__.return_value
    fake_socket_module = SimpleNamespace(
        SOCK_STREAM=socket.SOCK_STREAM,
        gaierror=socket.gaierror,
        getservbyport=socket.getservbyport,
        getaddrinfo=MagicMock(
            return_value=[(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))]
        ),
        socket=mock_socket_cls,
    )

    with patch("app.services.network.socket", fake_socket_module):
        mock_sock.connect.side_effect = ConnectionRefusedError()
        resp_closed = client.post(
            "/api/utils/port-check",
            json={"host": "example.com", "port": 443, "timeout_sec": 2},
        )

        mock_sock.connect.side_effect = TimeoutError()
        resp_timeout = client.post(
            "/api/utils/port-check",
            json={"host": "example.com", "port": 443, "timeout_sec": 2},
        )

    assert resp_closed.status_code == 200
    assert resp_closed.json()["status"] == "CLOSED"
    assert resp_closed.json()["service_hint"] == "HTTPS"
    assert resp_closed.json()["latency_ms"] is None

    assert resp_timeout.status_code == 200
    assert resp_timeout.json()["status"] == "TIMEOUT"
    assert resp_timeout.json()["latency_ms"] is None


def test_port_check_falls_back_from_ipv6_refused_to_ipv4_open() -> None:
    """Jika kandidat pertama (::1) menolak koneksi, port check mencoba kandidat berikutnya (127.0.0.1)."""
    mock_socket_cls = MagicMock()
    mock_sock = mock_socket_cls.return_value.__enter__.return_value
    mock_sock.connect.side_effect = [ConnectionRefusedError(), None]

    fake_socket_module = SimpleNamespace(
        SOCK_STREAM=socket.SOCK_STREAM,
        gaierror=socket.gaierror,
        getservbyport=socket.getservbyport,
        getaddrinfo=MagicMock(
            return_value=[
                (socket.AF_INET6, socket.SOCK_STREAM, 6, "", ("::1", 8000, 0, 0)),
                (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 8000)),
            ]
        ),
        socket=mock_socket_cls,
    )

    with patch("app.services.network.socket", fake_socket_module):
        response = client.post(
            "/api/utils/port-check",
            json={"host": "localhost", "port": 8000, "timeout_sec": 2},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "OPEN"
    assert body["resolved_ip"] == "127.0.0.1"
    assert isinstance(body["latency_ms"], float)


@pytest.mark.parametrize("private_target", ["127.0.0.1", "169.254.169.254", "10.0.0.5"])
def test_ssrf_guard_blocks_private_targets_when_enabled(
    monkeypatch: pytest.MonkeyPatch,
    private_target: str,
) -> None:
    """Saat BLOCK_PRIVATE_TARGETS=true, ping dan port-check menolak IP privat/loopback/metadata."""
    monkeypatch.setenv("BLOCK_PRIVATE_TARGETS", "true")

    ping_resp = client.post("/api/utils/ping", json={"host": private_target, "count": 1})
    assert ping_resp.status_code == 403
    assert ping_resp.json()["error"]["code"] == "PRIVATE_TARGET_BLOCKED"

    port_resp = client.post(
        "/api/utils/port-check",
        json={"host": private_target, "port": 80, "timeout_sec": 1},
    )
    assert port_resp.status_code == 403
    assert port_resp.json()["error"]["code"] == "PRIVATE_TARGET_BLOCKED"


def test_ssrf_guard_blocks_hostname_resolving_to_loopback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Hostname yang di-resolve ke IP privat/loopback juga harus diblokir saat mode publik aktif."""
    monkeypatch.setenv("BLOCK_PRIVATE_TARGETS", "true")

    with patch(
        "app.services.network.socket.getaddrinfo",
        return_value=[(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", 8000))],
    ):
        resp = client.post(
            "/api/utils/port-check",
            json={"host": "localhost", "port": 8000, "timeout_sec": 1},
        )

    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "PRIVATE_TARGET_BLOCKED"
