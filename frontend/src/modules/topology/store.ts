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
  onNodesChange: OnNodesChange<TopologyNode>
  onEdgesChange: OnEdgesChange<TopologyEdge>
  onConnect: (connection: Connection) => void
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
    nodes: preset.createNodes(),
    edges: preset.createEdges().map((edge) => ({
      ...edge,
      ...buildEdgePresentation(edge.data?.status ?? "up"),
    })),
    selectedElement: { kind: "node", id: preset.defaultSelectedNodeId },
    activePresetId: preset.id,
  }
}

function buildNewNode(
  deviceType: DeviceType,
  nodes: TopologyNode[]
): TopologyNode {
  const offset = (nodes.length % 5) * 32

  if (deviceType === "PC") {
    const num = getNextDeviceNumber(nodes, "PC")
    const id = `pc-${Date.now()}-${num}`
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
      position: { x: 100 + offset, y: 80 + offset },
      data,
    }
  }

  if (deviceType === "SWITCH") {
    const num = getNextDeviceNumber(nodes, "SW")
    const id = `sw-${Date.now()}-${num}`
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
      position: { x: 260 + offset, y: 120 + offset },
      data,
    }
  }

  const num = getNextDeviceNumber(nodes, "R")
  const id = `r-${Date.now()}-${num}`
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
    position: { x: 380 + offset, y: 160 + offset },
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

  onNodesChange: (changes) => {
    set((state) => {
      const nextNodes = changes.applyTo(state.nodes)
      const selectedStillExists =
        state.selectedElement?.kind !== "node" ||
        nextNodes.some((node) => node.id === state.selectedElement?.id)

      return {
        nodes: nextNodes,
        selectedElement: selectedStillExists ? state.selectedElement : null,
      }
    })
  },

  onEdgesChange: (changes) => {
    set((state) => {
      const nextEdges = changes.applyTo(state.edges)
      const selectedStillExists =
        state.selectedElement?.kind !== "edge" ||
        nextEdges.some((edge) => edge.id === state.selectedElement?.id)

      return {
        edges: nextEdges,
        selectedElement: selectedStillExists ? state.selectedElement : null,
      }
    })
  },

  onConnect: (connection) => {
    if (!connection.source || !connection.target) {
      return
    }
    if (connection.source === connection.target) {
      return
    }

    const { edges } = get()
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
    })
  },

  addDevice: (deviceType) => {
    set((state) => {
      const newNode = buildNewNode(deviceType, state.nodes)
      return {
        nodes: [...state.nodes, newNode],
        selectedElement: { kind: "node", id: newNode.id },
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
        }
      }

      return {
        edges: state.edges.filter((edge) => edge.id !== selectedElement.id),
        selectedElement: null,
      }
    })
  },

  selectElement: (element) => {
    set({ selectedElement: element })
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
    }))
  },

  resetTopology: () => {
    const { activePresetId } = get()
    set((state) => ({
      ...buildPresetState(activePresetId),
      resetVersion: state.resetVersion + 1,
    }))
  },
}))
