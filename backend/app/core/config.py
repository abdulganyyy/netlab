"""Application settings and safety limits for NetLab Backend."""

APP_TITLE = "NetLab Backend API"
APP_DESCRIPTION = "REST API untuk utilitas jaringan nyata pada Modul 3 NetLab."
APP_VERSION = "1.0.0"
SERVICE_NAME = "netlab-backend"

# Izinkan akses dari dev server Vite (localhost dan 127.0.0.1)
CORS_ORIGINS: list[str] = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

# Batas keamanan operasi jaringan (sesuai PRD Section 6.1)
PING_MIN_COUNT = 1
PING_MAX_COUNT = 5
PING_DEFAULT_COUNT = 4
PING_PER_PACKET_TIMEOUT_MS = 2000
PING_TOTAL_TIMEOUT_SEC = 10

DNS_TIMEOUT_SEC = 5.0

PORT_MIN = 1
PORT_MAX = 65535
PORT_CHECK_DEFAULT_TIMEOUT_SEC = 3.0
PORT_CHECK_MIN_TIMEOUT_SEC = 0.5
PORT_CHECK_MAX_TIMEOUT_SEC = 5.0
