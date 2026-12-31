import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ServerCrash,
  Terminal,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { BackendConnectionState, HealthResponse } from "../types"

interface BackendStatusBannerProps {
  status: BackendConnectionState
  health: HealthResponse | null
  errorMessage: string | null
  baseUrl: string
  lastCheckedAt: Date | null
  onRefresh: () => void
}

function formatCheckedTime(date: Date | null): string | null {
  if (!date) return null
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

export function BackendStatusBanner({
  status,
  health,
  errorMessage,
  baseUrl,
  lastCheckedAt,
  onRefresh,
}: BackendStatusBannerProps) {
  const isChecking = status === "checking"
  const isOnline = status === "online"
  const checkedLabel = formatCheckedTime(lastCheckedAt)

  const cardTone = isOnline
    ? "border-emerald-500/40 bg-emerald-500/5"
    : isChecking
      ? "border-border bg-muted/30"
      : "border-amber-500/40 bg-amber-500/5"

  return (
    <Card className={cardTone}>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              {isOnline && (
                <>
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Status Backend Lokal: Online</span>
                  <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                    Online
                  </Badge>
                </>
              )}

              {isChecking && (
                <>
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  <span>Memeriksa Koneksi Backend...</span>
                  <Badge variant="secondary">Checking</Badge>
                </>
              )}

              {status === "offline" && (
                <>
                  <ServerCrash className="size-4 text-amber-600 dark:text-amber-400" />
                  <span>Backend Lokal Tidak Terhubung</span>
                  <Badge
                    variant="outline"
                    className="border-amber-500/60 text-amber-700 dark:text-amber-300"
                  >
                    Offline
                  </Badge>
                </>
              )}
            </CardTitle>

            <CardDescription className="text-xs sm:text-sm">
              {isOnline && health ? (
                <>
                  Terhubung ke{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                    {baseUrl}
                  </code>{" "}
                  ({health.service} v{health.version}).
                  {checkedLabel && ` Terakhir dicek pukul ${checkedLabel}.`}
                </>
              ) : isChecking ? (
                <>
                  Menghubungi{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                    {baseUrl}/api/health
                  </code>
                  ...
                </>
              ) : (
                <>
                  {errorMessage ??
                    "Server FastAPI belum menyala atau tidak dapat dijangkau."}{" "}
                  Modul 1 dan Modul 2 tetap dapat digunakan secara normal.
                </>
              )}
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isChecking}
            className="shrink-0 gap-1.5 self-start"
          >
            <RefreshCw
              className={`size-3.5 ${isChecking ? "animate-spin" : ""}`}
            />
            {isChecking ? "Mengecek..." : "Refresh"}
          </Button>
        </div>
      </CardHeader>

      {status === "offline" && (
        <CardContent className="pt-0">
          <div className="rounded-md border bg-background/80 p-3 text-xs">
            <div className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
              <Terminal className="size-3.5 text-muted-foreground" />
              <span>Cara menyalakan backend lokal (dari folder backend/):</span>
            </div>
            <code className="block overflow-x-auto whitespace-nowrap font-mono text-xs text-muted-foreground">
              .\venv\Scripts\uvicorn app.main:app --reload --port 8000
            </code>
          </div>
        </CardContent>
      )}
    </Card>
  )
}
