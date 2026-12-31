import {
  addEdge,
  type Connection,
  type OnEdgesChange,
  type OnNodesChange,
} from "@xyflow/react"
import { create } from "zustand"
import { executeCliCommand } from "./engine"
import { TOPOLOGY_PRESETS, type PresetLabId } from "./presets"
import type {
  CliHistoryEntry,
  DeviceInterface,
  DeviceType,
  LinkStatus,
  SelectedElement,
  SwitchPort,
  TopologyEdge,
  TopologyNode,
  TopologyNodeData,
} from "./types"

interface TopologyState {
  nodes: TopologyNode[]
  edges: TopologyEdge[]
  selectedElement: SelectedElement
  activePresetId: PresetLabId
  resetVersion: number
  connectionError: string | null
  onNodesChange: OnNodesChange<TopologyNode>
  onEdgesChange: OnEdgesChange<TopologyEdge>
  onConnect: (connection: Connection) => void
  clearConnectionError: () => void
  addDevice: (deviceType: DeviceType) => void
  deleteSelected: () => void
  selectElement: (element: SelectedElement) => void
  updateDeviceLabel: (nodeId: string, label: string) => void
  updateInterfaceConfig: (
    nodeId: string,
    interfaceId: string,
    patch: Partial<Pick<DeviceInterface, "ipAddress" | "cidr" | "adminUp">>
  ) => void
  updatePcGateway: (nodeId: string, defaultGateway: string) => void
  updateSwitchPort: (
    nodeId: string,
    portId: string,
    patch: Partial<Pick<SwitchPort, "vlanId" | "adminUp">>
  ) => void
  toggleEdgeStatus: (edgeId: string) => void
  runCliCommand: (deviceId: string, rawCommand: string) => void
  clearCliHistory: (deviceId: string) => void
  loadPreset: (presetId: PresetLabId) => void
  resetTopology: () => void
}

function buildEdgePresentation(
  status: LinkStatus
): Pick<TopologyEdge, "data" | "style" | "label" | "labelStyle"> {
  if (status === "down") {
    return {
      data: { status: "down" },
      style: {
        strokeWidth: 2,
        stroke: "#ef4444",
        strokeDasharray: "6 4",
      },
      label: "DOWN",
      labelStyle: {
        fill: "#ef4444",
        fontSize: 10,
        fontWeight: 700,
      },
    }
  }

  return {
    data: { status: "up" },
    style: {
      strokeWidth: 2,
    },
    label: undefined,
    labelStyle: undefined,
  }
}

function getNextDeviceNumber(nodes: TopologyNode[], prefix: string): number {
  const usedNumbers = new Set<number>()
  for (const node of nodes) {
    const match = new RegExp(`^${prefix}-(\\d+)$`, "i").exec(node.data.label)
    if (match) {
      usedNumbers.add(Number(match[1]))
    }
  }

  let candidate = 1
  while (usedNumbers.has(candidate)) {
    candidate += 1
  }
  return candidate
}

function buildPresetState(presetId: PresetLabId): {
  nodes: TopologyNode[]
  edges: TopologyEdge[]
  selectedElement: SelectedElement
  activePresetId: PresetLabId
} {
  const preset =
    TOPOLOGY_PRESETS.find((item) => item.id === presetId) ?? TOPOLOGY_PRESETS[0]

  return {
    nodes: preset.createNodes().map((node) => ({
      ...node,
      selected: node.id === preset.defaultSelectedNodeId,
    })),
    edges: preset.createEdges().map((edge) => ({
      ...edge,
      selected: false,
      ...buildEdgePresentation(edge.data?.status ?? "up"),
    })),
    selectedElement: { kind: "node", id: preset.defaultSelectedNodeId },
    activePresetId: preset.id,
  }
}

const NODE_MIN_SPACING_X = 195
const NODE_MIN_SPACING_Y = 100
const PLACEMENT_STEP_X = 215
const PLACEMENT_STEP_Y = 115

function isPositionOccupied(
  candidate: { x: number; y: number },
  nodes: TopologyNode[]
): boolean {
  return nodes.some(
    (node) =>
      Math.abs(node.position.x - candidate.x) < NODE_MIN_SPACING_X &&
      Math.abs(node.position.y - candidate.y) < NODE_MIN_SPACING_Y
  )
}

function findNonOverlappingPosition(
  base: { x: number; y: number },
  nodes: TopologyNode[]
): { x: number; y: number } {
  const maxRows = 4
  const maxCols = 6

  for (let col = 0; col < maxCols; col += 1) {
    for (let row = 0; row < maxRows; row += 1) {
      const candidate = {
        x: base.x + col * PLACEMENT_STEP_X,
        y: base.y + row * PLACEMENT_STEP_Y,
      }
      if (!isPositionOccupied(candidate, nodes)) {
        return candidate
      }
    }
  }

  return {
    x: base.x + (nodes.length % maxCols) * PLACEMENT_STEP_X,
    y: base.y + maxRows * PLACEMENT_STEP_Y,
  }
}

function findPortOccupantEdge(
  edges: TopologyEdge[],
  nodeId: string,
  handleId: string | null | undefined
): TopologyEdge | undefined {
  const normalizedHandle = handleId ?? null
  return edges.find(
    (edge) =>
      (edge.source === nodeId &&
        (edge.sourceHandle ?? null) === normalizedHandle) ||
      (edge.target === nodeId &&
        (edge.targetHandle ?? null) === normalizedHandle)
  )
}

function applySelectionToElements(
  nodes: TopologyNode[],
  edges: TopologyEdge[],
  element: SelectedElement
): { nodes: TopologyNode[]; edges: TopologyEdge[] } {
  const selectedNodeId = element?.kind === "node" ? element.id : null
  const selectedEdgeId = element?.kind === "edge" ? element.id : null

  return {
    nodes: nodes.map((node) => ({
      ...node,
      selected: node.id === selectedNodeId,
    })),
    edges: edges.map((edge) => ({
      ...edge,
      selected: edge.id === selectedEdgeId,
    })),
  }
}

function buildNewNode(
  deviceType: DeviceType,
  nodes: TopologyNode[]
): TopologyNode {
  if (deviceType === "PC") {
    const num = getNextDeviceNumber(nodes, "PC")
    const id = `pc-${Date.now()}-${num}`
    const position = findNonOverlappingPosition({ x: 60, y: 60 }, nodes)
    const data: TopologyNodeData = {
      label: `PC-${num}`,
      deviceType: "PC",
      interfaces: [
        {
          id: "eth0",
          name: "eth0",
          ipAddress: `192.168.1.${Math.min(254, 10 + num * 10)}`,
          cidr: 24,
          adminUp: true,
        },
      ],
      defaultGateway: "192.168.1.1",
      cliHistory: [],
    }

    return {
      id,
      type: "pcNode",
      position,
      selected: true,
      data,
    }
  }

  if (deviceType === "SWITCH") {
    const num = getNextDeviceNumber(nodes, "SW")
    const id = `sw-${Date.now()}-${num}`
    const position = findNonOverlappingPosition({ x: 300, y: 150 }, nodes)
    const data: TopologyNodeData = {
      label: `SW-${num}`,
      deviceType: "SWITCH",
      ports: [
        { id: "fa0/1", name: "fa0/1", vlanId: 1, adminUp: true },
        { id: "fa0/2", name: "fa0/2", vlanId: 1, adminUp: true },
        { id: "fa0/3", name: "fa0/3", vlanId: 1, adminUp: true },
        { id: "fa0/4", name: "fa0/4", vlanId: 1, adminUp: true },
      ],
      cliHistory: [],
    }

    return {
      id,
      type: "switchNode",
      position,
      selected: true,
      data,
    }
  }

  const num = getNextDeviceNumber(nodes, "R")
  const id = `r-${Date.now()}-${num}`
  const position = findNonOverlappingPosition({ x: 540, y: 150 }, nodes)
  const data: TopologyNodeData = {
    label: `R-${num}`,
    deviceType: "ROUTER",
    interfaces: [
      {
        id: "gi0/0",
        name: "gi0/0",
        ipAddress: "192.168.1.1",
        cidr: 24,
        adminUp: true,
      },
      {
        id: "gi0/1",
        name: "gi0/1",
        ipAddress: "192.168.2.1",
        cidr: 24,
        adminUp: true,
      },
    ],
    cliHistory: [],
  }

  return {
    id,
    type: "routerNode",
    position,
    selected: true,
    data,
  }
}

const initialState = buildPresetState("default-same-subnet")

export const useTopologyStore = create<TopologyState>((set, get) => ({
  nodes: initialState.nodes,
  edges: initialState.edges,
  selectedElement: initialState.selectedElement,
  activePresetId: initialState.activePresetId,
  resetVersion: 0,
  connectionError: null,

  onNodesChange: (changes) => {
    set((state) => {
      const nextNodes = changes.applyTo(state.nodes)
      let nextSelected = state.selectedElement
      let nextEdges = state.edges

      // Sinkronkan perubahan seleksi dari React Flow (termasuk navigasi keyboard Tab + Enter/Space)
      for (const change of changes.getByType("select")) {
        if (change.selected) {
          nextSelected = { kind: "node", id: change.id }
          nextEdges = state.edges.map((edge) =>
            edge.selected ? { ...edge, selected: false } : edge
          )
        } else if (
          nextSelected?.kind === "node" &&
          nextSelected.id === change.id
        ) {
          nextSelected = null
        }
      }

      const selectedStillExists =
        nextSelected?.kind !== "node" ||
        nextNodes.some((node) => node.id === nextSelected?.id)

      return {
        nodes: nextNodes,
        edges: nextEdges,
        selectedElement: selectedStillExists ? nextSelected : null,
      }
    })
  },

  onEdgesChange: (changes) => {
    set((state) => {
      const nextEdges = changes.applyTo(state.edges)
      let nextSelected = state.selectedElement
      let nextNodes = state.nodes
      const hasRemoval = changes.getByType("remove").length > 0

      for (const change of changes.getByType("select")) {
        if (change.selected) {
          nextSelected = { kind: "edge", id: change.id }
          nextNodes = state.nodes.map((node) =>
            node.selected ? { ...node, selected: false } : node
          )
        } else if (
          nextSelected?.kind === "edge" &&
          nextSelected.id === change.id
        ) {
          nextSelected = null
        }
      }

      const selectedStillExists =
        nextSelected?.kind !== "edge" ||
        nextEdges.some((edge) => edge.id === nextSelected?.id)

      return {
        nodes: nextNodes,
        edges: nextEdges,
        selectedElement: selectedStillExists ? nextSelected : null,
        connectionError: hasRemoval ? null : state.connectionError,
      }
    })
  },

  onConnect: (connection) => {
    if (!connection.source || !connection.target) {
      return
    }
    if (connection.source === connection.target) {
      set({
        connectionError:
          "Tidak dapat menyambungkan kabel ke perangkat yang sama.",
      })
      return
    }

    const { edges, nodes } = get()
    const isDuplicate = edges.some(
      (edge) =>
        (edge.source === connection.source &&
          edge.sourceHandle === (connection.sourceHandle ?? null) &&
          edge.target === connection.target &&
          edge.targetHandle === (connection.targetHandle ?? null)) ||
        (edge.source === connection.target &&
          edge.sourceHandle === (connection.targetHandle ?? null) &&
          edge.target === connection.source &&
          edge.targetHandle === (connection.sourceHandle ?? null))
    )

    if (isDuplicate) {
      return
    }

    const sourceOccupant = findPortOccupantEdge(
      edges,
      connection.source,
      connection.sourceHandle
    )
    if (sourceOccupant) {
      const sourceLabel =
        nodes.find((node) => node.id === connection.source)?.data.label ??
        connection.source
      const portLabel = connection.sourceHandle ?? "port"
      set({
        connectionError: `Port ${sourceLabel} (${portLabel}) sudah terhubung ke kabel lain. Lepas kabel lama atau pilih port kosong.`,
      })
      return
    }

    const targetOccupant = findPortOccupantEdge(
      edges,
      connection.target,
      connection.targetHandle
    )
    if (targetOccupant) {
      const targetLabel =
        nodes.find((node) => node.id === connection.target)?.data.label ??
        connection.target
      const portLabel = connection.targetHandle ?? "port"
      set({
        connectionError: `Port ${targetLabel} (${portLabel}) sudah terhubung ke kabel lain. Lepas kabel lama atau pilih port kosong.`,
      })
      return
    }

    const newEdge: TopologyEdge = {
      id: `edge-${connection.source}-${connection.sourceHandle ?? "p"}-${connection.target}-${connection.targetHandle ?? "p"}-${Date.now()}`,
      source: connection.source,
      sourceHandle: connection.sourceHandle ?? undefined,
      target: connection.target,
      targetHandle: connection.targetHandle ?? undefined,
      ...buildEdgePresentation("up"),
    }

    set({
      edges: addEdge(newEdge, edges),
      connectionError: null,
    })
  },

  clearConnectionError: () => {
    set({ connectionError: null })
  },

  addDevice: (deviceType) => {
    set((state) => {
      const newNode = buildNewNode(deviceType, state.nodes)
      const nextNodes = [
        ...state.nodes.map((node) =>
          node.selected ? { ...node, selected: false } : node
        ),
        newNode,
      ]
      const nextEdges = state.edges.map((edge) =>
        edge.selected ? { ...edge, selected: false } : edge
      )
      return {
        nodes: nextNodes,
        edges: nextEdges,
        selectedElement: { kind: "node", id: newNode.id },
        connectionError: null,
      }
    })
  },

  deleteSelected: () => {
    set((state) => {
      const { selectedElement } = state
      if (!selectedElement) {
        return state
      }

      if (selectedElement.kind === "node") {
        const targetId = selectedElement.id
        return {
          nodes: state.nodes.filter((node) => node.id !== targetId),
          edges: state.edges.filter(
            (edge) => edge.source !== targetId && edge.target !== targetId
          ),
          selectedElement: null,
          connectionError: null,
        }
      }

      return {
        edges: state.edges.filter((edge) => edge.id !== selectedElement.id),
        selectedElement: null,
        connectionError: null,
      }
    })
  },

  selectElement: (element) => {
    set((state) => ({
      selectedElement: element,
      connectionError: null,
      ...applySelectionToElements(state.nodes, state.edges, element),
    }))
  },

  updateDeviceLabel: (nodeId, label) => {
    const trimmed = label.trim()
    if (!trimmed) {
      return
    }

    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: {
                ...node.data,
                label: trimmed,
              },
            }
          : node
      ),
    }))
  },

  updateInterfaceConfig: (nodeId, interfaceId, patch) => {
    set((state) => ({
      nodes: state.nodes.map((node) => {
        if (node.id !== nodeId || node.data.deviceType === "SWITCH") {
          return node
        }

        if (node.data.deviceType === "PC") {
          const current = node.data.interfaces[0]
          if (current.id !== interfaceId) {
            return node
          }
          return {
            ...node,
            data: {
              ...node.data,
              interfaces: [{ ...current, ...patch }],
            },
          }
        }

        return {
          ...node,
          data: {
            ...node.data,
            interfaces: node.data.interfaces.map((iface) =>
              iface.id === interfaceId ? { ...iface, ...patch } : iface
            ),
          },
        }
      }),
    }))
  },

  updatePcGateway: (nodeId, defaultGateway) => {
    set((state) => ({
      nodes: state.nodes.map((node) => {
        if (node.id !== nodeId || node.data.deviceType !== "PC") {
          return node
        }
        return {
          ...node,
          data: {
            ...node.data,
            defaultGateway,
          },
        }
      }),
    }))
  },

  updateSwitchPort: (nodeId, portId, patch) => {
    set((state) => ({
      nodes: state.nodes.map((node) => {
        if (node.id !== nodeId || node.data.deviceType !== "SWITCH") {
          return node
        }

        return {
          ...node,
          data: {
            ...node.data,
            ports: node.data.ports.map((port) =>
              port.id === portId ? { ...port, ...patch } : port
            ),
          },
        }
      }),
    }))
  },

  toggleEdgeStatus: (edgeId) => {
    set((state) => ({
      edges: state.edges.map((edge) => {
        if (edge.id !== edgeId) {
          return edge
        }
        const currentStatus = edge.data?.status ?? "up"
        const nextStatus: LinkStatus = currentStatus === "up" ? "down" : "up"
        return {
          ...edge,
          ...buildEdgePresentation(nextStatus),
        }
      }),
    }))
  },

  runCliCommand: (deviceId, rawCommand) => {
    const trimmed = rawCommand.trim()
    if (!trimmed) {
      return
    }

    set((state) => {
      const result = executeCliCommand(
        state.nodes,
        state.edges,
        deviceId,
        trimmed
      )

      return {
        nodes: state.nodes.map((node) => {
          if (node.id !== deviceId) {
            return node
          }

          if (result.action === "clear") {
            return {
              ...node,
              data: {
                ...node.data,
                cliHistory: [],
              },
            }
          }

          const newEntry: CliHistoryEntry = {
            id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            command: trimmed,
            output: result.output,
            isError: result.isError,
          }

          return {
            ...node,
            data: {
              ...node.data,
              cliHistory: [...node.data.cliHistory, newEntry],
            },
          }
        }),
      }
    })
  },

  clearCliHistory: (deviceId) => {
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === deviceId
          ? {
              ...node,
              data: {
                ...node.data,
                cliHistory: [],
              },
            }
          : node
      ),
    }))
  },

  loadPreset: (presetId) => {
    set((state) => ({
      ...buildPresetState(presetId),
      resetVersion: state.resetVersion + 1,
      connectionError: null,
    }))
  },

  resetTopology: () => {
    const { activePresetId } = get()
    set((state) => ({
      ...buildPresetState(activePresetId),
      resetVersion: state.resetVersion + 1,
      connectionError: null,
    }))
  },
}))
