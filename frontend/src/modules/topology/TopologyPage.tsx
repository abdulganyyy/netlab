import { FlaskConical, Share2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CliTerminal } from "./components/CliTerminal"
import { InspectorPanel } from "./components/InspectorPanel"
import { TopologyCanvas } from "./components/TopologyCanvas"
import { TOPOLOGY_PRESETS } from "./presets"
import { useTopologyStore } from "./store"

export function TopologyPage() {
  const nodes = useTopologyStore((state) => state.nodes)
  const edges = useTopologyStore((state) => state.edges)
  const activePresetId = useTopologyStore((state) => state.activePresetId)
  const loadPreset = useTopologyStore((state) => state.loadPreset)

  const activePreset = TOPOLOGY_PRESETS.find(
    (preset) => preset.id === activePresetId
  )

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
        <Badge variant="secondary">Phase 3 · Selesai</Badge>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <FlaskConical className="size-3.5 text-primary" />
              Preset Lab Troubleshooting
            </div>
            <p className="text-xs text-muted-foreground">
              {activePreset?.description}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TOPOLOGY_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                type="button"
                size="xs"
                variant={activePresetId === preset.id ? "default" : "outline"}
                onClick={() => loadPreset(preset.id)}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Share2 className="size-4" />
              Kanvas Topologi (React Flow)
            </CardTitle>
            <CardDescription>
              Tambah perangkat, atur posisi, dan hubungkan kabel antar port.
              State tersimpan di Zustand ({nodes.length} perangkat,{" "}
              {edges.length} kabel).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TopologyCanvas />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <InspectorPanel />
          <CliTerminal />
        </div>
      </div>
    </section>
  )
}
