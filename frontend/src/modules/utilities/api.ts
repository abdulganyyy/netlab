import type {
  BackendErrorEnvelope,
  DnsLookupRequest,
  DnsLookupResponse,
  HealthResponse,
  PingRequest,
  PingResponse,
  PortCheckRequest,
  PortCheckResponse,
} from "./types"

export const DEFAULT_API_BASE_URL = "http://localhost:8000"

const HEALTH_TIMEOUT_MS = 4000
const PING_TIMEOUT_MS = 15000
const DNS_TIMEOUT_MS = 8000
const PORT_CHECK_TIMEOUT_MS = 8000

export interface ApiClientErrorOptions {
  message: string
  status?: number
  code?: string
  detail?: string | null
  isOffline?: boolean
  isTimeout?: boolean
}

/**
 * Error terstruktur dari API client Modul 3 agar UI mudah membedakan
 * kondisi backend offline, timeout, dan error validasi/bisnis dari FastAPI.
 */
export class ApiClientError extends Error {
  readonly status: number
  readonly code: string
  readonly detail: string | null
  readonly isOffline: boolean
  readonly isTimeout: boolean

  constructor(options: ApiClientErrorOptions) {
    super(options.message)
    this.name = "ApiClientError"
    this.status = options.status ?? 0
    this.code = options.code ?? "UNKNOWN_ERROR"
    this.detail = options.detail ?? null
    this.isOffline = options.isOffline ?? false
    this.isTimeout = options.isTimeout ?? false
  }
}

export function getApiBaseUrl(overrideBaseUrl?: string): string {
  const raw =
    overrideBaseUrl ??
    import.meta.env.VITE_API_BASE_URL ??
    DEFAULT_API_BASE_URL
  const trimmed = raw.trim().replace(/\/+$/, "")
  return trimmed || DEFAULT_API_BASE_URL
}

function isBackendErrorEnvelope(value: unknown): value is BackendErrorEnvelope {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  if (typeof record.error !== "object" || record.error === null) return false
  const err = record.error as Record<string, unknown>
  return typeof err.code === "string" && typeof err.message === "string"
}

interface RequestOptions {
  method: "GET" | "POST"
  body?: unknown
  timeoutMs: number
  baseUrl?: string
  signal?: AbortSignal
}

async function requestJson<T>(path: string, options: RequestOptions): Promise<T> {
  const url = `${getApiBaseUrl(options.baseUrl)}${path}`
  const controller = new AbortController()
  let timedOut = false

  const timer = globalThis.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, options.timeoutMs)

  const handleExternalAbort = () => {
    controller.abort()
  }

  if (options.signal) {
    if (options.signal.aborted) {
      globalThis.clearTimeout(timer)
      throw new ApiClientError({
        message: "Permintaan dibatalkan.",
        code: "REQUEST_ABORTED",
      })
    }
    options.signal.addEventListener("abort", handleExternalAbort, {
      once: true,
    })
  }

  let response: Response
  try {
    response = await fetch(url, {
      method: options.method,
      headers:
        options.body !== undefined
          ? { "Content-Type": "application/json" }
          : undefined,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    })
  } catch (error) {
    if (timedOut) {
      throw new ApiClientError({
        status: 408,
        code: "REQUEST_TIMEOUT",
        message: "Permintaan ke backend melebihi batas waktu.",
        detail: `Tidak ada respons dalam ${Math.round(options.timeoutMs / 1000)} detik.`,
        isTimeout: true,
      })
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiClientError({
        code: "REQUEST_ABORTED",
        message: "Permintaan dibatalkan.",
      })
    }

    throw new ApiClientError({
      status: 0,
      code: "BACKEND_OFFLINE",
      message: "Backend FastAPI lokal tidak dapat dihubungi.",
      detail: `Pastikan server berjalan di ${getApiBaseUrl(options.baseUrl)}.`,
      isOffline: true,
    })
  } finally {
    globalThis.clearTimeout(timer)
    options.signal?.removeEventListener("abort", handleExternalAbort)
  }

  let parsedBody: unknown = null
  try {
    parsedBody = await response.json()
  } catch {
    parsedBody = null
  }

  if (!response.ok) {
    if (isBackendErrorEnvelope(parsedBody)) {
      throw new ApiClientError({
        status: response.status,
        code: parsedBody.error.code,
        message: parsedBody.error.message,
        detail: parsedBody.error.detail ?? null,
      })
    }

    throw new ApiClientError({
      status: response.status,
      code: `HTTP_${response.status}`,
      message: `Server mengembalikan status error (${response.status}).`,
    })
  }

  if (parsedBody === null) {
    throw new ApiClientError({
      status: response.status,
      code: "INVALID_RESPONSE",
      message: "Respons server bukan JSON yang valid.",
    })
  }

  return parsedBody as T
}

export interface CallOptions {
  baseUrl?: string
  timeoutMs?: number
  signal?: AbortSignal
}

export function checkHealth(options: CallOptions = {}): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health", {
    method: "GET",
    timeoutMs: options.timeoutMs ?? HEALTH_TIMEOUT_MS,
    baseUrl: options.baseUrl,
    signal: options.signal,
  })
}

export function runPing(
  payload: PingRequest,
  options: CallOptions = {},
): Promise<PingResponse> {
  return requestJson<PingResponse>("/api/utils/ping", {
    method: "POST",
    body: payload,
    timeoutMs: options.timeoutMs ?? PING_TIMEOUT_MS,
    baseUrl: options.baseUrl,
    signal: options.signal,
  })
}

export function runDnsLookup(
  payload: DnsLookupRequest,
  options: CallOptions = {},
): Promise<DnsLookupResponse> {
  return requestJson<DnsLookupResponse>("/api/utils/dns", {
    method: "POST",
    body: payload,
    timeoutMs: options.timeoutMs ?? DNS_TIMEOUT_MS,
    baseUrl: options.baseUrl,
    signal: options.signal,
  })
}

export function runPortCheck(
  payload: PortCheckRequest,
  options: CallOptions = {},
): Promise<PortCheckResponse> {
  return requestJson<PortCheckResponse>("/api/utils/port-check", {
    method: "POST",
    body: payload,
    timeoutMs: options.timeoutMs ?? PORT_CHECK_TIMEOUT_MS,
    baseUrl: options.baseUrl,
    signal: options.signal,
  })
}
