import { afterEach, describe, expect, it, vi } from "vitest"
import {
  ApiClientError,
  checkHealth,
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  runDnsLookup,
  runPing,
  runPortCheck,
} from "./api"

function createJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("getApiBaseUrl", () => {
  it("menggunakan default URL atau menghapus trailing slash pada override", () => {
    expect(getApiBaseUrl()).toBe(DEFAULT_API_BASE_URL)
    expect(getApiBaseUrl("http://127.0.0.1:9000///")).toBe(
      "http://127.0.0.1:9000",
    )
  })
})

describe("API client Modul 3 (mock fetch)", () => {
  it("checkHealth mengembalikan status ok saat backend online (200)", async () => {
    const payload = {
      status: "ok",
      service: "netlab-backend",
      version: "1.0.0",
    }
    const fetchMock = vi.fn().mockResolvedValue(createJsonResponse(payload, 200))
    vi.stubGlobal("fetch", fetchMock)

    const result = await checkHealth({ baseUrl: "http://localhost:8000" })

    expect(result).toEqual(payload)
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/health",
      expect.objectContaining({ method: "GET" }),
    )
  })

  it("melempar ApiClientError dengan isOffline=true saat server mati / network error", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(new TypeError("Failed to fetch"))
    vi.stubGlobal("fetch", fetchMock)

    let caught: unknown
    try {
      await checkHealth({ baseUrl: "http://localhost:8000" })
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ApiClientError)
    const apiErr = caught as ApiClientError
    expect(apiErr.isOffline).toBe(true)
    expect(apiErr.isTimeout).toBe(false)
    expect(apiErr.code).toBe("BACKEND_OFFLINE")
    expect(apiErr.status).toBe(0)
  })

  it("melempar ApiClientError dengan isTimeout=true saat request melewati batas waktu", async () => {
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"))
          })
        }),
    )
    vi.stubGlobal("fetch", fetchMock)

    let caught: unknown
    try {
      await checkHealth({ baseUrl: "http://localhost:8000", timeoutMs: 20 })
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ApiClientError)
    const apiErr = caught as ApiClientError
    expect(apiErr.isTimeout).toBe(true)
    expect(apiErr.isOffline).toBe(false)
    expect(apiErr.code).toBe("REQUEST_TIMEOUT")
    expect(apiErr.status).toBe(408)
  })

  it("runPing mengirim POST /api/utils/ping dan mengembalikan data terstruktur", async () => {
    const pingResponse = {
      host: "1.1.1.1",
      resolved_ip: "1.1.1.1",
      packets_transmitted: 4,
      packets_received: 4,
      packet_loss_percent: 0,
      rtt_ms: { min: 10.1, avg: 11.4, max: 13.0 },
      logs: [{ seq: 1, ttl: 57, time_ms: 10.1, status: "reply" }],
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValue(createJsonResponse(pingResponse, 200))
    vi.stubGlobal("fetch", fetchMock)

    const result = await runPing(
      { host: "1.1.1.1", count: 4 },
      { baseUrl: "http://localhost:8000" },
    )

    expect(result).toEqual(pingResponse)
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/utils/ping",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host: "1.1.1.1", count: 4 }),
      }),
    )
  })

  it("menangani error validasi 422 dari FastAPI sesuai format PRD", async () => {
    const errorEnvelope = {
      error: {
        code: "INVALID_HOST",
        message: "Format host tidak valid.",
        detail: "Validasi gagal pada field 'host': Format host tidak valid.",
      },
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValue(createJsonResponse(errorEnvelope, 422))
    vi.stubGlobal("fetch", fetchMock)

    let caught: unknown
    try {
      await runPing(
        { host: "bad;host", count: 4 },
        { baseUrl: "http://localhost:8000" },
      )
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(ApiClientError)
    const apiErr = caught as ApiClientError
    expect(apiErr.status).toBe(422)
    expect(apiErr.code).toBe("INVALID_HOST")
    expect(apiErr.message).toBe("Format host tidak valid.")
    expect(apiErr.detail).toContain("field 'host'")
    expect(apiErr.isOffline).toBe(false)
  })

  it("runDnsLookup menangani sukses 200 dan error NXDOMAIN 404", async () => {
    const dnsSuccess = {
      domain: "example.com",
      record_type: "A",
      records: [{ value: "93.184.216.34", ttl: 3600 }],
      query_time_ms: 18.2,
    }
    const nxdomainEnvelope = {
      error: {
        code: "DNS_NXDOMAIN",
        message: "Domain 'tidak-ada.invalid' tidak ditemukan (NXDOMAIN).",
        detail: "Periksa kembali nama domain yang Anda masukkan.",
      },
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(dnsSuccess, 200))
      .mockResolvedValueOnce(createJsonResponse(nxdomainEnvelope, 404))
    vi.stubGlobal("fetch", fetchMock)

    const okResult = await runDnsLookup(
      { domain: "example.com", record_type: "A" },
      { baseUrl: "http://localhost:8000" },
    )
    expect(okResult).toEqual(dnsSuccess)

    await expect(
      runDnsLookup(
        { domain: "tidak-ada.invalid", record_type: "A" },
        { baseUrl: "http://localhost:8000" },
      ),
    ).rejects.toMatchObject({
      status: 404,
      code: "DNS_NXDOMAIN",
    })
  })

  it("runPortCheck mengembalikan status OPEN dan menangani fallback error HTTP non-envelope", async () => {
    const portSuccess = {
      host: "example.com",
      resolved_ip: "93.184.216.34",
      port: 443,
      status: "OPEN",
      latency_ms: 21.5,
      service_hint: "HTTPS",
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(createJsonResponse(portSuccess, 200))
      .mockResolvedValueOnce(new Response("Internal Error", { status: 500 }))
    vi.stubGlobal("fetch", fetchMock)

    const okResult = await runPortCheck(
      { host: "example.com", port: 443 },
      { baseUrl: "http://localhost:8000" },
    )
    expect(okResult).toEqual(portSuccess)

    await expect(
      runPortCheck(
        { host: "example.com", port: 443 },
        { baseUrl: "http://localhost:8000" },
      ),
    ).rejects.toMatchObject({
      status: 500,
      code: "HTTP_500",
    })
  })
})
