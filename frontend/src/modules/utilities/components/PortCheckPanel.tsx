import { type FormEvent, useEffect, useRef, useState } from "react"
import { Loader2, PlugZap } from "lucide-react"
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
import { ApiClientError, runPortCheck } from "../api"
import type { PortCheckResponse, PortStatus } from "../types"
import {
  PORT_MAX,
  PORT_MIN,
  validateHostOrIp,
  validatePort,
} from "../validation"
import { UtilityErrorAlert, type UtilityErrorInfo } from "./UtilityErrorAlert"

interface PortCheckPanelProps {
  isBackendReady: boolean
  apiBaseUrl: string
  onBackendOffline: (message: string) => void
}

const PORT_STATUS_META: Record<
  PortStatus,
  { badgeClass: string; summary: string }
> = {
  OPEN: {
    badgeClass: "bg-emerald-600 text-white hover:bg-emerald-600",
    summary:
      "Port menerima koneksi TCP (layanan aktif dan dapat dijangkau dari backend).",
  },
  CLOSED: {
    badgeClass: "bg-destructive text-destructive-foreground",
    summary:
      "Host merespons, tetapi koneksi ditolak (tidak ada layanan yang listen pada port ini).",
  },
  TIMEOUT: {
    badgeClass: "bg-amber-600 text-white hover:bg-amber-600",
    summary:
      "Tidak ada respons hingga batas timeout (kemungkinan diblokir firewall atau host tidak merespons).",
  },
}

const COMMON_PORTS = [
  { port: 22, label: "22 (SSH)" },
  { port: 80, label: "80 (HTTP)" },
  { port: 443, label: "443 (HTTPS)" },
  { port: 8000, label: "8000 (FastAPI)" },
] as const

export function PortCheckPanel({
  isBackendReady,
  apiBaseUrl,
  onBackendOffline,
}: PortCheckPanelProps) {
  const [host, setHost] = useState("")
  const [portInput, setPortInput] = useState("443")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<UtilityErrorInfo | null>(null)
  const [result, setResult] = useState<PortCheckResponse | null>(null)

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

    const portCheck = validatePort(portInput)
    if (!portCheck.valid) {
      setError({ message: portCheck.error, code: "VALIDATION_ERROR" })
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setIsLoading(true)
    setError(null)

    try {
      const response = await runPortCheck(
        { host: hostCheck.value, port: portCheck.value },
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
          message: "Terjadi kesalahan saat memeriksa port TCP.",
        })
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }

  const statusMeta = result ? PORT_STATUS_META[result.status] : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <PlugZap className="size-4 text-primary" />
          TCP Port Check
        </CardTitle>
        <CardDescription>
          Periksa keterjangkauan satu port TCP ({PORT_MIN}–{PORT_MAX}) pada
          host atau IP target dengan timeout ketat.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-3"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="port-host"
                className="text-xs font-medium text-muted-foreground"
              >
                Target Host / IP
              </label>
              <Input
                id="port-host"
                name="host"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder="Contoh: example.com atau localhost"
                disabled={!isBackendReady || isLoading}
                aria-invalid={Boolean(error)}
              />
            </div>

            <div className="w-full space-y-1.5 sm:w-36">
              <label
                htmlFor="port-number"
                className="text-xs font-medium text-muted-foreground"
              >
                Port TCP ({PORT_MIN}–{PORT_MAX})
              </label>
              <Input
                id="port-number"
                name="port"
                type="number"
                min={PORT_MIN}
                max={PORT_MAX}
                value={portInput}
                onChange={(event) => setPortInput(event.target.value)}
                placeholder="443"
                disabled={!isBackendReady || isLoading}
                aria-invalid={Boolean(error)}
              />
            </div>

            <Button
              type="submit"
              disabled={!isBackendReady || isLoading}
              className="gap-1.5 sm:min-w-32"
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Mengecek...
                </>
              ) : (
                "Check Port"
              )}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>Port umum:</span>
            {COMMON_PORTS.map((item) => (
              <Button
                key={item.port}
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-2 font-mono text-[11px]"
                disabled={!isBackendReady || isLoading}
                onClick={() => setPortInput(String(item.port))}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </form>

        {!isBackendReady && (
          <p className="text-xs text-muted-foreground">
            Nyalakan server backend FastAPI terlebih dahulu untuk menjalankan
            Port Check.
          </p>
        )}

        {error && <UtilityErrorAlert error={error} />}

        {result && statusMeta && (
          <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Badge className={statusMeta.badgeClass}>{result.status}</Badge>
                <span className="font-mono text-sm font-semibold">
                  {result.host}:{result.port}
                </span>
                {result.service_hint && (
                  <Badge variant="secondary" className="font-mono text-xs">
                    {result.service_hint}
                  </Badge>
                )}
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                IP: {result.resolved_ip}
              </span>
            </div>

            <p className="text-sm text-muted-foreground">
              {statusMeta.summary}
            </p>

            <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-3">
              <div className="rounded-md border bg-background/70 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Port</p>
                <p className="font-mono text-sm font-semibold">{result.port}</p>
              </div>
              <div className="rounded-md border bg-background/70 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">Latency</p>
                <p className="font-mono text-sm font-semibold">
                  {result.latency_ms !== null ? `${result.latency_ms} ms` : "-"}
                </p>
              </div>
              <div className="col-span-2 rounded-md border bg-background/70 px-3 py-2 sm:col-span-1">
                <p className="text-[11px] text-muted-foreground">Service Hint</p>
                <p className="font-mono text-sm font-semibold">
                  {result.service_hint ?? "-"}
                </p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
