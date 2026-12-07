import { Cpu, Share2, Terminal } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function TopologyPage() {
  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Modul 2: Mini-Topology &amp; CLI Simulator
            </h1>
            <Badge variant="outline">Frontend Only</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Rancang topologi PC, Switch, dan Router di kanvas React Flow lalu
            lakukan troubleshooting lewat terminal CLI simulasi.
          </p>
        </div>
        <Badge variant="secondary">Placeholder · Target Phase 3</Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Share2 className="size-4" />
              Kanvas Topologi (React Flow)
            </CardTitle>
            <CardDescription>
              Area interaktif untuk menambah perangkat dan menyambungkan kabel
              (Zustand sebagai single source of truth).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button disabled size="sm" variant="outline">
                + Tambah PC
              </Button>
              <Button disabled size="sm" variant="outline">
                + Tambah Switch
              </Button>
              <Button disabled size="sm" variant="outline">
                + Tambah Router
              </Button>
            </div>
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed bg-muted/30 text-sm text-muted-foreground">
              Kanvas @xyflow/react akan diintegrasikan pada Phase 3.
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Cpu className="size-4" />
                Device Inspector
              </CardTitle>
              <CardDescription>
                Konfigurasi IP Address, Subnet Mask, Gateway, VLAN port, dan
                status kabel.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Pilih perangkat atau kabel di kanvas untuk mengubah parameter.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Terminal className="size-4" />
                CLI Simulator
              </CardTitle>
              <CardDescription>
                Dukungan perintah:{" "}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">
                  ping
                </code>
                ,{" "}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">
                  ipconfig
                </code>
                ,{" "}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">
                  show ip interface brief
                </code>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-md bg-zinc-950 p-3 font-mono text-xs text-zinc-400">
                PC-1&gt; _ (Menunggu Simulation Engine Phase 3)
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  )
}
