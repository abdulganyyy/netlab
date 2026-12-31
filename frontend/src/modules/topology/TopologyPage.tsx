import { FlaskConical, Share2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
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
import { TOPOLOGY_PRESETS, type PresetLabId } from "./presets"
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
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight sm:text-xl">
              Modul 2: Mini-Topology &amp; CLI Simulator
            </h1>
            <Badge variant="outline" className="text-[11px]">
              Frontend Only
            </Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {activePreset?.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <label
            htmlFor="preset-lab-select"
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
          >
            <FlaskConical className="size-3.5 text-primary" />
            Preset Lab:
          </label>
          <select
            id="preset-lab-select"
            name="presetLab"
            value={activePresetId}
            onChange={(e) => loadPreset(e.target.value as PresetLabId)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {TOPOLOGY_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Share2 className="size-4" />
              Kanvas Topologi (React Flow)
            </CardTitle>
            <CardDescription className="text-xs">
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
