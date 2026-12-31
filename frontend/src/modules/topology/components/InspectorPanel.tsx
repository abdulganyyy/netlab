import { useMemo, useState } from "react"
import { AlertTriangle, Cable, Cpu, Power } from "lucide-react"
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
import { cn } from "@/lib/utils"
import {
  cidrToSubnetMask,
  findIpConflicts,
  validateHostIpv4,
} from "../ipHelpers"
import { useTopologyStore } from "../store"
import type {
  DeviceInterface,
  PCNodeData,
  RouterNodeData,
  SwitchNodeData,
  TopologyEdge,
  TopologyNode,
} from "../types"

const CIDR_OPTIONS = Array.from({ length: 25 }, (_, index) => index + 8)

interface InterfaceEditorProps {
  nodeId: string
  iface: DeviceInterface
  warnOnEmptyIp: boolean
  conflicts: Map<string, string[]>
}

function InterfaceEditor({
  nodeId,
  iface,
  warnOnEmptyIp,
  conflicts,
}: InterfaceEditorProps) {
  const updateInterfaceConfig = useTopologyStore(
    (state) => state.updateInterfaceConfig
  )

  const [ipDraft, setIpDraft] = useState(iface.ipAddress)
  const [ipError, setIpError] = useState<string | null>(null)

  const handleIpChange = (rawValue: string) => {
    setIpDraft(rawValue)
    const validation = validateHostIpv4(rawValue, iface.cidr)

    if (!validation.valid) {
      setIpError(validation.error)
      return
    }

    setIpError(null)
    updateInterfaceConfig(nodeId, iface.id, {
      ipAddress: validation.normalizedIp,
    })
  }

  const handleCidrChange = (nextCidr: number) => {
    updateInterfaceConfig(nodeId, iface.id, { cidr: nextCidr })
    const validation = validateHostIpv4(ipDraft, nextCidr)
    if (!validation.valid) {
      setIpError(validation.error)
    } else {
      setIpError(null)
      if (validation.normalizedIp !== iface.ipAddress) {
        updateInterfaceConfig(nodeId, iface.id, {
          ipAddress: validation.normalizedIp,
        })
      }
    }
  }

  const isEmptyIpWarning = warnOnEmptyIp && !ipError && iface.ipAddress === ""

  const normalizedConflictOwners = iface.ipAddress
    ? conflicts.get(iface.ipAddress)
    : undefined

  return (
    <div className="space-y-2.5 rounded-md border bg-muted/25 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold">{iface.name}</span>
          {normalizedConflictOwners && (
            <Badge variant="destructive" className="gap-1 text-[10px]">
              <AlertTriangle className="size-3" />
              IP Conflict
            </Badge>
          )}
        </div>

        <Button
          type="button"
          size="xs"
          variant={iface.adminUp ? "outline" : "destructive"}
          onClick={() =>
            updateInterfaceConfig(nodeId, iface.id, {
              adminUp: !iface.adminUp,
            })
          }
          className="gap-1"
        >
          <Power className="size-3" />
          {iface.adminUp ? "UP" : "DOWN"}
        </Button>
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${nodeId}-${iface.id}-ip`}
          className="text-[11px] font-medium text-muted-foreground"
        >
          IPv4 Address
        </label>
        <Input
          id={`${nodeId}-${iface.id}-ip`}
          name={`${iface.id}-ip`}
          value={ipDraft}
          onChange={(e) => handleIpChange(e.target.value)}
          placeholder="192.168.1.10"
          className={cn(
            "h-8 font-mono text-xs",
            ipError && "border-destructive focus-visible:ring-destructive/30"
          )}
        />
        {ipError ? (
          <p className="text-[11px] text-destructive">{ipError}</p>
        ) : (
          isEmptyIpWarning && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Alamat IP belum diatur — perangkat tidak dapat mengirim/menerima ping.
            </p>
          )
        )}
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${nodeId}-${iface.id}-cidr`}
          className="text-[11px] font-medium text-muted-foreground"
        >
          Prefix / Subnet Mask
        </label>
        <select
          id={`${nodeId}-${iface.id}-cidr`}
          name={`${iface.id}-cidr`}
          value={iface.cidr}
          onChange={(e) => handleCidrChange(Number(e.target.value))}
          className="h-8 w-full rounded-md border border-input bg-background px-2.5 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {CIDR_OPTIONS.map((prefix) => (
            <option key={prefix} value={prefix}>
              /{prefix} — {cidrToSubnetMask(prefix)}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

interface NodeInspectorFormProps {
  node: TopologyNode
  conflicts: Map<string, string[]>
}

function NodeInspectorForm({ node, conflicts }: NodeInspectorFormProps) {
  const updateDeviceLabel = useTopologyStore((state) => state.updateDeviceLabel)
  const updatePcGateway = useTopologyStore((state) => state.updatePcGateway)
  const updateSwitchPort = useTopologyStore((state) => state.updateSwitchPort)

  const [labelDraft, setLabelDraft] = useState(node.data.label)
  const [labelError, setLabelError] = useState<string | null>(null)

  const initialGateway =
    node.data.deviceType === "PC" ? node.data.defaultGateway : ""
  const pcCidr =
    node.data.deviceType === "PC"
      ? (node.data as PCNodeData).interfaces[0].cidr
      : 24
  const [gatewayDraft, setGatewayDraft] = useState(initialGateway)
  const [gatewayError, setGatewayError] = useState<string | null>(null)

  const handleLabelChange = (rawValue: string) => {
    setLabelDraft(rawValue)
    if (rawValue.trim().length === 0) {
      setLabelError("Nama perangkat tidak boleh kosong.")
      return
    }
    setLabelError(null)
    updateDeviceLabel(node.id, rawValue)
  }

  const handleGatewayChange = (rawValue: string) => {
    setGatewayDraft(rawValue)
    const validation = validateHostIpv4(rawValue, pcCidr)
    if (!validation.valid) {
      setGatewayError(validation.error)
      return
    }
    setGatewayError(null)
    updatePcGateway(node.id, validation.normalizedIp)
  }

  const liveGatewayValidation =
    gatewayError === null && node.data.deviceType === "PC"
      ? validateHostIpv4(gatewayDraft, pcCidr)
      : null
  const displayedGatewayError =
    gatewayError ??
    (liveGatewayValidation && !liveGatewayValidation.valid
      ? liveGatewayValidation.error
      : null)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          Tipe Perangkat
        </span>
        <Badge variant="outline">{node.data.deviceType}</Badge>
      </div>

      <div className="space-y-1">
        <label
          htmlFor={`${node.id}-label`}
          className="text-[11px] font-medium text-muted-foreground"
        >
          Nama Perangkat
        </label>
        <Input
          id={`${node.id}-label`}
          name="deviceLabel"
          value={labelDraft}
          onChange={(e) => handleLabelChange(e.target.value)}
          placeholder="Contoh: PC-1"
          className={cn(
            "h-8 text-xs",
            labelError && "border-destructive focus-visible:ring-destructive/30"
          )}
        />
        {labelError && (
          <p className="text-[11px] text-destructive">{labelError}</p>
        )}
      </div>

      {node.data.deviceType === "PC" && (
        <>
          <InterfaceEditor
            key={`${node.id}-${(node.data as PCNodeData).interfaces[0].id}`}
            nodeId={node.id}
            iface={(node.data as PCNodeData).interfaces[0]}
            warnOnEmptyIp={true}
            conflicts={conflicts}
          />

          <div className="space-y-1">
            <label
              htmlFor={`${node.id}-gateway`}
              className="text-[11px] font-medium text-muted-foreground"
            >
              Default Gateway (Opsional)
            </label>
            <Input
              id={`${node.id}-gateway`}
              name="defaultGateway"
              value={gatewayDraft}
              onChange={(e) => handleGatewayChange(e.target.value)}
              placeholder="192.168.1.1"
              className={cn(
                "h-8 font-mono text-xs",
                displayedGatewayError &&
                  "border-destructive focus-visible:ring-destructive/30"
              )}
            />
            {displayedGatewayError ? (
              <p className="text-[11px] text-destructive">
                {displayedGatewayError}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Diperlukan jika berkomunikasi ke subnet berbeda lewat Router.
              </p>
            )}
          </div>
        </>
      )}

      {node.data.deviceType === "ROUTER" && (
        <div className="space-y-2.5">
          {(node.data as RouterNodeData).interfaces.map((iface) => (
            <InterfaceEditor
              key={`${node.id}-${iface.id}`}
              nodeId={node.id}
              iface={iface}
              warnOnEmptyIp={false}
              conflicts={conflicts}
            />
          ))}
        </div>
      )}

      {node.data.deviceType === "SWITCH" && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            Konfigurasi Port &amp; VLAN
          </p>
          <div className="space-y-1.5">
            {(node.data as SwitchNodeData).ports.map((port) => (
              <div
                key={port.id}
                className="flex items-center justify-between gap-2 rounded-md border bg-muted/25 px-2.5 py-2"
              >
                <span className="font-mono text-xs font-medium">
                  {port.name}
                </span>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1">
                    <label
                      htmlFor={`${node.id}-${port.id}-vlan`}
                      className="text-[11px] text-muted-foreground"
                    >
                      VLAN
                    </label>
                    <Input
                      id={`${node.id}-${port.id}-vlan`}
                      name={`vlan-${port.id}`}
                      type="number"
                      min={1}
                      max={4094}
                      value={port.vlanId}
                      onChange={(e) => {
                        const parsed = Number(e.target.value)
                        if (
                          Number.isInteger(parsed) &&
                          parsed >= 1 &&
                          parsed <= 4094
                        ) {
                          updateSwitchPort(node.id, port.id, {
                            vlanId: parsed,
                          })
                        }
                      }}
                      className="h-7 w-16 px-2 font-mono text-xs"
                    />
                  </div>

                  <Button
                    type="button"
                    size="xs"
                    variant={port.adminUp ? "outline" : "destructive"}
                    onClick={() =>
                      updateSwitchPort(node.id, port.id, {
                        adminUp: !port.adminUp,
                      })
                    }
                  >
                    {port.adminUp ? "UP" : "DOWN"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

interface EdgeInspectorProps {
  edge: TopologyEdge
  nodes: TopologyNode[]
}

function EdgeInspector({ edge, nodes }: EdgeInspectorProps) {
  const toggleEdgeStatus = useTopologyStore((state) => state.toggleEdgeStatus)

  const sourceNode = nodes.find((node) => node.id === edge.source)
  const targetNode = nodes.find((node) => node.id === edge.target)
  const status = edge.data?.status ?? "up"
  const isUp = status === "up"

  return (
    <div className="space-y-3 rounded-md border bg-muted/25 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Cable className="size-3.5" />
          Status Koneksi Kabel
        </div>
        <Badge variant={isUp ? "secondary" : "destructive"}>
          {isUp ? "LINK UP" : "LINK DOWN"}
        </Badge>
      </div>

      <div className="rounded bg-background/80 px-2.5 py-2 font-mono text-xs text-muted-foreground">
        {sourceNode?.data.label ?? edge.source} ({edge.sourceHandle ?? "-"})
        {" ↔ "}
        {targetNode?.data.label ?? edge.target} ({edge.targetHandle ?? "-"})
      </div>

      <Button
        type="button"
        size="sm"
        variant={isUp ? "destructive" : "default"}
        onClick={() => toggleEdgeStatus(edge.id)}
        className="w-full"
      >
        {isUp ? "Putuskan Kabel (Set DOWN)" : "Sambungkan Kabel (Set UP)"}
      </Button>
    </div>
  )
}

export function InspectorPanel() {
  const nodes = useTopologyStore((state) => state.nodes)
  const edges = useTopologyStore((state) => state.edges)
  const selectedElement = useTopologyStore((state) => state.selectedElement)
  const resetVersion = useTopologyStore((state) => state.resetVersion)

  const conflicts = useMemo(() => findIpConflicts(nodes), [nodes])

  const selectedNode =
    selectedElement?.kind === "node"
      ? nodes.find((node) => node.id === selectedElement.id)
      : undefined

  const selectedEdge =
    selectedElement?.kind === "edge"
      ? edges.find((edge) => edge.id === selectedElement.id)
      : undefined

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Cpu className="size-4" />
            Device Inspector
          </span>
          {conflicts.size > 0 && (
            <Badge variant="destructive" className="gap-1 text-[10px]">
              <AlertTriangle className="size-3" />
              {conflicts.size} IP Conflict
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Klik perangkat atau kabel di kanvas untuk mengatur IP, subnet mask,
          gateway, VLAN, atau status link.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 text-sm">
        {conflicts.size > 0 && (
          <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
            <div className="font-semibold">Terdeteksi IP Conflict:</div>
            {Array.from(conflicts.entries()).map(([ip, owners]) => (
              <div key={ip} className="font-mono text-[11px]">
                {ip}: {owners.join(", ")}
              </div>
            ))}
          </div>
        )}

        {selectedNode ? (
          <NodeInspectorForm
            key={`${selectedNode.id}-${resetVersion}`}
            node={selectedNode}
            conflicts={conflicts}
          />
        ) : selectedEdge ? (
          <EdgeInspector edge={selectedEdge} nodes={nodes} />
        ) : (
          <p className="text-muted-foreground">
            Belum ada elemen dipilih. Klik salah satu PC, Switch, Router, atau
            kabel di kanvas.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
