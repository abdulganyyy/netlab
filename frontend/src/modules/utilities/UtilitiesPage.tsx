import { Activity, Globe, PlugZap, ServerCrash } from "lucide-react"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function UtilitiesPage() {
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
        <Badge variant="secondary">Placeholder · Target Phase 4–5</Badge>
      </div>

      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <ServerCrash className="size-4 text-amber-600 dark:text-amber-400" />
            Status Backend Lokal: Belum Dihubungkan
          </CardTitle>
          <CardDescription>
            Modul 1 dan Modul 2 tetap berjalan normal tanpa backend. API FastAPI
            untuk modul ini akan dibangun di Phase 4 dan dihubungkan pada Phase
            5.
          </CardDescription>
        </CardHeader>
      </Card>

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
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Real ICMP Ping</CardTitle>
              <CardDescription>
                POST /api/utils/ping (maksimal 5 paket, validasi host ketat).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 sm:flex-row">
              <Input disabled placeholder="Contoh: 1.1.1.1 atau google.com" />
              <Button disabled variant="secondary">
                Run Ping
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dns">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">DNS Record Lookup</CardTitle>
              <CardDescription>
                POST /api/utils/dns (A, AAAA, MX, TXT, NS).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 sm:flex-row">
              <Input disabled placeholder="Contoh: example.com" />
              <Button disabled variant="secondary">
                Lookup
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="port">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">TCP Port Check</CardTitle>
              <CardDescription>
                POST /api/utils/port-check (1 port per request, timeout 3 detik).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 sm:flex-row">
              <Input disabled placeholder="Host (contoh: example.com)" />
              <Input disabled className="sm:w-32" placeholder="Port (443)" />
              <Button disabled variant="secondary">
                Check Port
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </section>
  )
}
