import type { TopologyEdge, TopologyNode } from "./types"

export type PresetLabId =
  | "default-same-subnet"
  | "inter-subnet-router"
  | "lab-broken-cable"
  | "lab-missing-gateway"
  | "lab-vlan-mismatch"

export interface TopologyPreset {
  id: PresetLabId
  label: string
  description: string
  defaultSelectedNodeId: string
  createNodes: () => TopologyNode[]
  createEdges: () => TopologyEdge[]
}

export const TOPOLOGY_PRESETS: TopologyPreset[] = [
  {
    id: "default-same-subnet",
    label: "Default: Same Subnet",
    description: "PC-1 dan PC-2 dalam subnet 192.168.1.0/24 terhubung via SW-1.",
    defaultSelectedNodeId: "pc-1",
    createNodes: () => [
      {
        id: "pc-1",
        type: "pcNode",
        position: { x: 60, y: 150 },
        data: {
          label: "PC-1",
          deviceType: "PC",
          interfaces: [
            {
              id: "eth0",
              name: "eth0",
              ipAddress: "192.168.1.10",
              cidr: 24,
              adminUp: true,
            },
          ],
          defaultGateway: "192.168.1.1",
          cliHistory: [],
        },
      },
      {
        id: "sw-1",
        type: "switchNode",
        position: { x: 310, y: 145 },
        data: {
          label: "SW-1",
          deviceType: "SWITCH",
          ports: [
            { id: "fa0/1", name: "fa0/1", vlanId: 1, adminUp: true },
            { id: "fa0/2", name: "fa0/2", vlanId: 1, adminUp: true },
            { id: "fa0/3", name: "fa0/3", vlanId: 1, adminUp: true },
            { id: "fa0/4", name: "fa0/4", vlanId: 1, adminUp: true },
          ],
          cliHistory: [],
        },
      },
      {
        id: "pc-2",
        type: "pcNode",
        position: { x: 560, y: 150 },
        data: {
          label: "PC-2",
          deviceType: "PC",
          interfaces: [
            {
              id: "eth0",
              name: "eth0",
              ipAddress: "192.168.1.20",
              cidr: 24,
              adminUp: true,
            },
          ],
          defaultGateway: "192.168.1.1",
          cliHistory: [],
        },
      },
    ],
    createEdges: () => [
      {
        id: "edge-pc-1-sw-1",
        source: "pc-1",
        sourceHandle: "eth0",
        target: "sw-1",
        targetHandle: "fa0/1",
        data: { status: "up" },
      },
      {
        id: "edge-sw-1-pc-2",
        source: "sw-1",
        sourceHandle: "fa0/2",
        target: "pc-2",
        targetHandle: "eth0",
        data: { status: "up" },
      },
    ],
  },
  {
    id: "inter-subnet-router",
    label: "Sukses: Beda Subnet (Router)",
    description:
      "PC-1 (192.168.1.10/24) terhubung ke PC-2 (192.168.2.20/24) melalui R-1.",
    defaultSelectedNodeId: "pc-1",
    createNodes: () => [
      {
        id: "pc-1",
        type: "pcNode",
        position: { x: 40, y: 150 },
        data: {
          label: "PC-1",
          deviceType: "PC",
          interfaces: [
            {
              id: "eth0",
              name: "eth0",
              ipAddress: "192.168.1.10",
              cidr: 24,
              adminUp: true,
            },
          ],
          defaultGateway: "192.168.1.1",
          cliHistory: [],
        },
      },
      {
        id: "sw-1",
        type: "switchNode",
        position: { x: 240, y: 145 },
        data: {
          label: "SW-1",
          deviceType: "SWITCH",
          ports: [
            { id: "fa0/1", name: "fa0/1", vlanId: 1, adminUp: true },
            { id: "fa0/2", name: "fa0/2", vlanId: 1, adminUp: true },
            { id: "fa0/3", name: "fa0/3", vlanId: 1, adminUp: true },
            { id: "fa0/4", name: "fa0/4", vlanId: 1, adminUp: true },
          ],
          cliHistory: [],
        },
      },
      {
        id: "r-1",
        type: "routerNode",
        position: { x: 450, y: 140 },
        data: {
          label: "R-1",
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
        },
      },
      {
        id: "sw-2",
        type: "switchNode",
        position: { x: 670, y: 145 },
        data: {
          label: "SW-2",
          deviceType: "SWITCH",
          ports: [
            { id: "fa0/1", name: "fa0/1", vlanId: 1, adminUp: true },
            { id: "fa0/2", name: "fa0/2", vlanId: 1, adminUp: true },
            { id: "fa0/3", name: "fa0/3", vlanId: 1, adminUp: true },
            { id: "fa0/4", name: "fa0/4", vlanId: 1, adminUp: true },
          ],
          cliHistory: [],
        },
      },
      {
        id: "pc-2",
        type: "pcNode",
        position: { x: 880, y: 150 },
        data: {
          label: "PC-2",
          deviceType: "PC",
          interfaces: [
            {
              id: "eth0",
              name: "eth0",
              ipAddress: "192.168.2.20",
              cidr: 24,
              adminUp: true,
            },
          ],
          defaultGateway: "192.168.2.1",
          cliHistory: [],
        },
      },
    ],
    createEdges: () => [
      {
        id: "edge-pc1-sw1",
        source: "pc-1",
        sourceHandle: "eth0",
        target: "sw-1",
        targetHandle: "fa0/1",
        data: { status: "up" },
      },
      {
        id: "edge-sw1-r1",
        source: "sw-1",
        sourceHandle: "fa0/2",
        target: "r-1",
        targetHandle: "gi0/0",
        data: { status: "up" },
      },
      {
        id: "edge-r1-sw2",
        source: "r-1",
        sourceHandle: "gi0/1",
        target: "sw-2",
        targetHandle: "fa0/1",
        data: { status: "up" },
      },
      {
        id: "edge-sw2-pc2",
        source: "sw-2",
        sourceHandle: "fa0/2",
        target: "pc-2",
        targetHandle: "eth0",
        data: { status: "up" },
      },
    ],
  },
  {
    id: "lab-broken-cable",
    label: "Lab 1: Kabel Putus",
    description:
      "Coba ping 192.168.1.20 dari PC-1, lalu perbaiki kabel yang statusnya DOWN.",
    defaultSelectedNodeId: "pc-1",
    createNodes: () =>
      TOPOLOGY_PRESETS[0].createNodes(),
    createEdges: () => [
      {
        id: "edge-pc-1-sw-1",
        source: "pc-1",
        sourceHandle: "eth0",
        target: "sw-1",
        targetHandle: "fa0/1",
        data: { status: "down" },
      },
      {
        id: "edge-sw-1-pc-2",
        source: "sw-1",
        sourceHandle: "fa0/2",
        target: "pc-2",
        targetHandle: "eth0",
        data: { status: "up" },
      },
    ],
  },
  {
    id: "lab-missing-gateway",
    label: "Lab 2: Tanpa Gateway",
    description:
      "PC-1 dan PC-2 beda subnet lewat R-1, tetapi Default Gateway PC-1 kosong.",
    defaultSelectedNodeId: "pc-1",
    createNodes: () => {
      const nodes = TOPOLOGY_PRESETS[1].createNodes()
      return nodes.map((node) =>
        node.id === "pc-1" && node.data.deviceType === "PC"
          ? {
              ...node,
              data: {
                ...node.data,
                defaultGateway: "",
              },
            }
          : node
      )
    },
    createEdges: () => TOPOLOGY_PRESETS[1].createEdges(),
  },
  {
    id: "lab-vlan-mismatch",
    label: "Lab 3: Beda VLAN",
    description:
      "PC-1 di port fa0/1 (VLAN 10) dan PC-2 di port fa0/2 (VLAN 20) pada SW-1.",
    defaultSelectedNodeId: "pc-1",
    createNodes: () => {
      const nodes = TOPOLOGY_PRESETS[0].createNodes()
      return nodes.map((node) => {
        if (node.id === "sw-1" && node.data.deviceType === "SWITCH") {
          return {
            ...node,
            data: {
              ...node.data,
              ports: node.data.ports.map((port) => {
                if (port.id === "fa0/1") return { ...port, vlanId: 10 }
                if (port.id === "fa0/2") return { ...port, vlanId: 20 }
                return port
              }),
            },
          }
        }
        return node
      })
    },
    createEdges: () => TOPOLOGY_PRESETS[0].createEdges(),
  },
]
