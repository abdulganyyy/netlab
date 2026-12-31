import { useEffect, useState } from "react"
import { Activity, Globe, PlugZap } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiClientError, checkHealth, getApiBaseUrl } from "./api"
import { BackendStatusBanner } from "./components/BackendStatusBanner"
import { DnsPanel } from "./components/DnsPanel"
import { PingPanel } from "./components/PingPanel"
import { PortCheckPanel } from "./components/PortCheckPanel"
import type { BackendConnectionState, HealthResponse } from "./types"

export function UtilitiesPage() {
  const apiBaseUrl = getApiBaseUrl()
  const [connectionState, setConnectionState] =
    useState<BackendConnectionState>("checking")
  const [healthInfo, setHealthInfo] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let isCancelled = false

    async function probeBackendHealth() {
      try {
        const result = await checkHealth({
          baseUrl: apiBaseUrl,
        })
        if (isCancelled) return

        setHealthInfo(result)
        setConnectionState("online")
        setLastCheckedAt(new Date())
      } catch (error) {
        if (isCancelled) return

        const message =
          error instanceof ApiClientError
            ? error.message
            : "Gagal memeriksa status server backend."

        setHealthInfo(null)
        setHealthError(message)
        setConnectionState("offline")
        setLastCheckedAt(new Date())
      }
    }

    void probeBackendHealth()

    return () => {
      isCancelled = true
    }
  }, [apiBaseUrl, refreshTick])

  const handleRefreshHealth = () => {
    setConnectionState("checking")
    setHealthError(null)
    setRefreshTick((prev) => prev + 1)
  }

  const handleBackendOffline = (message: string) => {
    setHealthInfo(null)
    setHealthError(message)
    setConnectionState("offline")
    setLastCheckedAt(new Date())
  }

  const isBackendReady = connectionState === "online"

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Modul 3: Real Network Utilities
            </h1>
            <Badge variant="outline">Full-Stack (FastAPI)</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Jalankan diagnosa jaringan sungguhan (Ping, DNS Lookup, TCP Port
            Check) melalui backend Python FastAPI lokal.
          </p>
        </div>
        <Badge variant="secondary">Phase 5 · Integrasi API</Badge>
      </div>

      <BackendStatusBanner
        status={connectionState}
        health={healthInfo}
        errorMessage={healthError}
        baseUrl={apiBaseUrl}
        lastCheckedAt={lastCheckedAt}
        onRefresh={handleRefreshHealth}
      />

      <Tabs defaultValue="ping" className="space-y-4">
        <TabsList>
          <TabsTrigger value="ping" className="gap-1.5">
            <Activity className="size-4" />
            Ping
          </TabsTrigger>
          <TabsTrigger value="dns" className="gap-1.5">
            <Globe className="size-4" />
            DNS Lookup
          </TabsTrigger>
          <TabsTrigger value="port" className="gap-1.5">
            <PlugZap className="size-4" />
            Port Check
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ping">
          <PingPanel
            isBackendReady={isBackendReady}
            apiBaseUrl={apiBaseUrl}
            onBackendOffline={handleBackendOffline}
          />
        </TabsContent>

        <TabsContent value="dns">
          <DnsPanel
            isBackendReady={isBackendReady}
            apiBaseUrl={apiBaseUrl}
            onBackendOffline={handleBackendOffline}
          />
        </TabsContent>

        <TabsContent value="port">
          <PortCheckPanel
            isBackendReady={isBackendReady}
            apiBaseUrl={apiBaseUrl}
            onBackendOffline={handleBackendOffline}
          />
        </TabsContent>
      </Tabs>
    </section>
  )
}
