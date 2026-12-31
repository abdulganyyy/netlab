import "@xyflow/react/dist/style.css"

import { useEffect } from "react"
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  ReactFlow,
  useReactFlow,
  type NodeTypes,
} from "@xyflow/react"
import {
  AlertTriangle,
  Monitor,
  Network,
  RotateCcw,
  Router,
  Trash2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTopologyStore } from "../store"
import { PCNode, RouterNode, SwitchNode } from "./DeviceNodes"

const topologyNodeTypes: NodeTypes = {
  pcNode: PCNode,
  switchNode: SwitchNode,
  routerNode: RouterNode,
}

function ViewportAutoFit({ presetKey }: { presetKey: string }) {
  const { fitView } = useReactFlow()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.2, duration: 250 })
    }, 30)
    return () => window.clearTimeout(timer)
  }, [fitView, presetKey])

  return null
}

export function TopologyCanvas() {
  const nodes = useTopologyStore((state) => state.nodes)
  const edges = useTopologyStore((state) => state.edges)
  const selectedElement = useTopologyStore((state) => state.selectedElement)
  const activePresetId = useTopologyStore((state) => state.activePresetId)
  const resetVersion = useTopologyStore((state) => state.resetVersion)
  const connectionError = useTopologyStore((state) => state.connectionError)
  const onNodesChange = useTopologyStore((state) => state.onNodesChange)
  const onEdgesChange = useTopologyStore((state) => state.onEdgesChange)
  const onConnect = useTopologyStore((state) => state.onConnect)
  const clearConnectionError = useTopologyStore(
    (state) => state.clearConnectionError
  )
  const addDevice = useTopologyStore((state) => state.addDevice)
  const deleteSelected = useTopologyStore((state) => state.deleteSelected)
  const selectElement = useTopologyStore((state) => state.selectElement)
  const resetTopology = useTopologyStore((state) => state.resetTopology)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => addDevice("PC")}
            className="gap-1.5"
          >
            <Monitor className="size-3.5 text-blue-600 dark:text-blue-400" />
            + Tambah PC
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => addDevice("SWITCH")}
            className="gap-1.5"
          >
            <Network className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            + Tambah Switch
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => addDevice("ROUTER")}
            className="gap-1.5"
          >
            <Router className="size-3.5 text-amber-600 dark:text-amber-400" />
            + Tambah Router
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={!selectedElement}
            onClick={deleteSelected}
            className="gap-1.5"
          >
            <Trash2 className="size-3.5" />
            Hapus Terpilih
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={resetTopology}
            className="gap-1.5"
          >
            <RotateCcw className="size-3.5" />
            Reset
          </Button>
        </div>
      </div>

      {connectionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-3.5 shrink-0" />
            <span>{connectionError}</span>
          </div>
          <button
            type="button"
            onClick={clearConnectionError}
            aria-label="Tutup peringatan koneksi"
            className="rounded p-0.5 transition-colors hover:bg-amber-500/20"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <div className="h-[460px] w-full overflow-hidden rounded-lg border bg-muted/20">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={topologyNodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          connectionMode={ConnectionMode.Loose}
          onNodeClick={(_event, node) =>
            selectElement({ kind: "node", id: node.id })
          }
          onEdgeClick={(_event, edge) =>
            selectElement({ kind: "edge", id: edge.id })
          }
          onPaneClick={() => selectElement(null)}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
          <Controls showInteractive={false} />
          <ViewportAutoFit presetKey={`${activePresetId}-${resetVersion}`} />
        </ReactFlow>
      </div>

      <p className="text-xs text-muted-foreground">
        Tips: Tarik titik port di sisi perangkat untuk menyambungkan kabel, atau
        klik perangkat/kabel untuk memilih dan menghapusnya.
      </p>
    </div>
  )
}
