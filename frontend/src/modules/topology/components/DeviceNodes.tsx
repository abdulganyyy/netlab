import { memo } from "react"
import { Handle, Position, type NodeProps } from "@xyflow/react"
import { Monitor, Network, Router } from "lucide-react"
import { cn } from "@/lib/utils"
import type {
  PCNodeData,
  RouterNodeData,
  SwitchNodeData,
  TopologyNode,
} from "../types"

export const PCNode = memo(function PCNode({
  data,
  selected,
}: NodeProps<TopologyNode>) {
  const pcData = data as PCNodeData
  const primaryInterface = pcData.interfaces[0]
  const isUp = primaryInterface?.adminUp ?? true
  const ipLabel = primaryInterface?.ipAddress
    ? `${primaryInterface.ipAddress}/${primaryInterface.cidr}`
    : "No IP"

  return (
    <div
      className={cn(
        "min-w-[148px] rounded-lg border bg-card px-3 py-2.5 text-card-foreground shadow-xs transition-all",
        selected
          ? "border-primary ring-2 ring-primary/30"
          : "border-border hover:border-primary/50"
      )}
    >
      <div className="flex items-center gap-2">
        <div
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-md",
            isUp
              ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
              : "bg-destructive/10 text-destructive"
          )}
        >
          <Monitor className="size-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold">
              {pcData.label}
            </span>
            {!isUp && (
              <span className="rounded bg-destructive/15 px-1 text-[9px] font-semibold text-destructive">
                DOWN
              </span>
            )}
          </div>
          <div
            className={cn(
              "truncate font-mono text-[11px] text-muted-foreground",
              !isUp && "line-through opacity-70"
            )}
          >
            {ipLabel}
          </div>
        </div>
      </div>

      <Handle
        id="eth0"
        type="source"
        position={Position.Right}
        className={cn(
          "!size-2.5 !border-2 !border-background",
          isUp ? "!bg-blue-500" : "!bg-destructive"
        )}
        title="eth0"
      />
    </div>
  )
})

export const SwitchNode = memo(function SwitchNode({
  data,
  selected,
}: NodeProps<TopologyNode>) {
  const switchData = data as SwitchNodeData

  return (
    <div
      className={cn(
        "min-w-[156px] rounded-lg border bg-card px-3 py-2.5 text-card-foreground shadow-xs transition-all",
        selected
          ? "border-primary ring-2 ring-primary/30"
          : "border-border hover:border-primary/50"
      )}
    >
      <div className="flex items-center gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Network className="size-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold">
            {switchData.label}
          </div>
          <div className="truncate text-[11px] text-muted-foreground">
            L2 Switch · {switchData.ports.length} ports
          </div>
        </div>
      </div>

      <Handle
        id="fa0/1"
        type="source"
        position={Position.Left}
        className="!size-2.5 !border-2 !border-background !bg-emerald-500"
        title="fa0/1"
      />
      <Handle
        id="fa0/2"
        type="source"
        position={Position.Right}
        className="!size-2.5 !border-2 !border-background !bg-emerald-500"
        title="fa0/2"
      />
      <Handle
        id="fa0/3"
        type="source"
        position={Position.Top}
        className="!size-2.5 !border-2 !border-background !bg-emerald-500"
        title="fa0/3"
      />
      <Handle
        id="fa0/4"
        type="source"
        position={Position.Bottom}
        className="!size-2.5 !border-2 !border-background !bg-emerald-500"
        title="fa0/4"
      />
    </div>
  )
})

export const RouterNode = memo(function RouterNode({
  data,
  selected,
}: NodeProps<TopologyNode>) {
  const routerData = data as RouterNodeData
  const gi0 = routerData.interfaces[0]
  const gi1 = routerData.interfaces[1]

  return (
    <div
      className={cn(
        "min-w-[168px] rounded-lg border bg-card px-3 py-2.5 text-card-foreground shadow-xs transition-all",
        selected
          ? "border-primary ring-2 ring-primary/30"
          : "border-border hover:border-primary/50"
      )}
    >
      <div className="flex items-center gap-2">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <Router className="size-4" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold">
            {routerData.label}
          </div>
          <div
            className={cn(
              "truncate font-mono text-[10px] text-muted-foreground",
              gi0 && !gi0.adminUp && "line-through text-destructive/80"
            )}
          >
            {gi0
              ? `g0/0: ${gi0.ipAddress ? `${gi0.ipAddress}/${gi0.cidr}` : "-"}`
              : "No IP"}
          </div>
          {gi1 && (
            <div
              className={cn(
                "truncate font-mono text-[10px] text-muted-foreground",
                !gi1.adminUp && "line-through text-destructive/80"
              )}
            >
              {`g0/1: ${gi1.ipAddress ? `${gi1.ipAddress}/${gi1.cidr}` : "-"}`}
            </div>
          )}
        </div>
      </div>

      <Handle
        id="gi0/0"
        type="source"
        position={Position.Left}
        className={cn(
          "!size-2.5 !border-2 !border-background",
          gi0?.adminUp === false ? "!bg-destructive" : "!bg-amber-500"
        )}
        title="gi0/0"
      />
      <Handle
        id="gi0/1"
        type="source"
        position={Position.Right}
        className={cn(
          "!size-2.5 !border-2 !border-background",
          gi1?.adminUp === false ? "!bg-destructive" : "!bg-amber-500"
        )}
        title="gi0/1"
      />
    </div>
  )
})
