import { type FormEvent, useEffect, useRef, useState } from "react"
import { Activity, Loader2, Terminal } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ApiClientError, runPing } from "../api"
import type { PingLogItem, PingResponse } from "../types"
import {
  PING_DEFAULT_COUNT,
  PING_MAX_COUNT,
  PING_MIN_COUNT,
  validateHostOrIp,
  validatePingCount,
} from "../validation"
import { UtilityErrorAlert, type UtilityErrorInfo } from "./UtilityErrorAlert"

interface PingPanelProps {
  isBackendReady: boolean
  apiBaseUrl: string
  onBackendOffline: (message: string) => void
}

const COUNT_OPTIONS = Array.from(
  { length: PING_MAX_COUNT - PING_MIN_COUNT + 1 },
  (_, idx) => PING_MIN_COUNT + idx,
)

function getPingStatusBadge(result: PingResponse) {
  if (result.packets_received === 0) {
    return {
      label: "Unreachable",
      className: "bg-destructive text-destructive-foreground",
    }
  }
  if (result.packet_loss_percent > 0) {
    return {
      label: "Partial Loss",
      className: "bg-amber-600 text-white hover:bg-amber-600",
    }
  }
  return {
    label: "Reachable",
    className: "bg-emerald-600 text-white hover:bg-emerald-600",
  }
}

function formatPingLogLine(hostLabel: string, item: PingLogItem): string {
  if (item.status === "reply") {
    const ttlPart = item.ttl !== null ? ` ttl=${item.ttl}` : ""
    const timePart =
      item.time_ms !== null ? ` time=${item.time_ms} ms` : ""
    return `Reply from ${hostLabel}: icmp_seq=${item.seq}${ttlPart}${timePart}`
  }
  if (item.status === "timeout") {
    return `Request timed out (icmp_seq=${item.seq})`
  }
  return `Transmit error (icmp_seq=${item.seq})`
}

export function PingPanel({
  isBackendReady,
  apiBaseUrl,
  onBackendOffline,
}: PingPanelProps) {
  const [host, setHost] = useState("")
  const [count, setCount] = useState<number>(PING_DEFAULT_COUNT)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<UtilityErrorInfo | null>(null)
  const [result, setResult] = useState<PingResponse | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const hostCheck = validateHostOrIp(host)
    if (!hostCheck.valid) {
      setError({ message: hostCheck.error, code: "VALIDATION_ERROR" })
      return
    }

    const countCheck = validatePingCount(count)
    if (!countCheck.valid) {
      setError({ message: countCheck.error, code: "VALIDATION_ERROR" })
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setIsLoading(true)
    setError(null)

    try {
      const response = await runPing(
        { host: hostCheck.value, count: countCheck.value },
        { baseUrl: apiBaseUrl, signal: controller.signal },
      )
      if (!controller.signal.aborted) {
        setResult(response)
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "REQUEST_ABORTED") return
        if (err.isOffline) {
          onBackendOffline(err.message)
        }
        setError({
          code: err.code,
          message: err.message,
          detail: err.detail,
        })
      } else {
        setError({
          code: "UNKNOWN_ERROR",
          message: "Terjadi kesalahan saat menjalankan ping.",
        })
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }

  const statusBadge = result ? getPingStatusBadge(result) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="size-4 text-primary" />
          Real ICMP Ping
        </CardTitle>
        <CardDescription>
          Uji konektivitas dan latensi (RTT) ke alamat IP atau domain target
          melalui backend FastAPI (1–{PING_MAX_COUNT} paket).
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="ping-host"
              className="text-xs font-medium text-muted-foreground"
            >
              Target Host / IP
            </label>
            <Input
              id="ping-host"
              name="host"
              value={host}
              onChange={(event) => setHost(event.target.value)}
              placeholder="Contoh: 1.1.1.1 atau google.com"
              disabled={!isBackendReady || isLoading}
              aria-invalid={Boolean(error)}
            />
          </div>

          <div className="w-full space-y-1.5 sm:w-36">
            <label
              htmlFor="ping-count"
              className="text-xs font-medium text-muted-foreground"
            >
              Jumlah Paket
            </label>
            <select
              id="ping-count"
              name="count"
              value={count}
              onChange={(event) => setCount(Number(event.target.value))}
              disabled={!isBackendReady || isLoading}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
            >
              {COUNT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} paket
                </option>
              ))}
            </select>
          </div>

          <Button
            type="submit"
            disabled={!isBackendReady || isLoading}
            className="gap-1.5 sm:min-w-32"
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menjalankan...
              </>
            ) : (
              "Run Ping"
            )}
          </Button>
        </form>

        {!isBackendReady && (
          <p className="text-xs text-muted-foreground">
            Nyalakan server backend FastAPI terlebih dahulu untuk menjalankan
            Real Ping.
          </p>
        )}

        {error && <UtilityErrorAlert error={error} />}

        {result && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-xs text-muted-foreground">Status</p>
                <div className="mt-1 flex items-center gap-2">
                  {statusBadge && (
                    <Badge className={statusBadge.className}>
                      {statusBadge.label}
                    </Badge>
                  )}
                </div>
                <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                  IP: {result.resolved_ip ?? "-"}
                </p>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-xs text-muted-foreground">Packet Loss</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {result.packet_loss_percent}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {result.packets_received}/{result.packets_transmitted} paket
                  diterima
                </p>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-xs text-muted-foreground">Latency Avg</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {result.rtt_ms ? `${result.rtt_ms.avg} ms` : "-"}
                </p>
                <p className="text-xs text-muted-foreground">Rata-rata RTT</p>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="text-xs text-muted-foreground">Min / Max RTT</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {result.rtt_ms
                    ? `${result.rtt_ms.min} / ${result.rtt_ms.max} ms`
                    : "-"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Minimum &amp; maksimum
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-100">
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/80 px-3.5 py-2 text-xs text-zinc-400">
                <div className="flex items-center gap-1.5 font-medium">
                  <Terminal className="size-3.5" />
                  <span>Ping Output Log</span>
                </div>
                <span className="font-mono">{result.host}</span>
              </div>

              <div className="max-h-64 space-y-1 overflow-y-auto p-3.5 font-mono text-xs leading-relaxed">
                <p className="text-zinc-400">
                  $ ping -c {result.packets_transmitted} {result.host}
                </p>
                <p className="text-zinc-300">
                  Pinging {result.host} [
                  {result.resolved_ip ?? result.host}]:
                </p>

                {result.logs.length === 0 ? (
                  <p className="text-amber-400">
                    Tidak ada baris balasan paket yang diterima dari host.
                  </p>
                ) : (
                  result.logs.map((item) => {
                    const lineColor =
                      item.status === "reply"
                        ? "text-emerald-400"
                        : item.status === "timeout"
                          ? "text-amber-400"
                          : "text-red-400"
                    return (
                      <p key={item.seq} className={lineColor}>
                        {formatPingLogLine(
                          result.resolved_ip ?? result.host,
                          item,
                        )}
                      </p>
                    )
                  })
                )}

                <p className="pt-2 text-zinc-400">
                  --- {result.host} ping statistics ---
                </p>
                <p className="text-zinc-300">
                  {result.packets_transmitted} packets transmitted,{" "}
                  {result.packets_received} received,{" "}
                  {result.packet_loss_percent}% packet loss
                  {result.rtt_ms
                    ? `, rtt min/avg/max = ${result.rtt_ms.min}/${result.rtt_ms.avg}/${result.rtt_ms.max} ms`
                    : ""}
                </p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
