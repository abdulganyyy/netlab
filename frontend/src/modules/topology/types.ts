import type { Edge, Node } from "@xyflow/react"

export type DeviceType = "PC" | "SWITCH" | "ROUTER"

export type TopologyNodeType = "pcNode" | "switchNode" | "routerNode"

export interface DeviceInterface {
  id: string
  name: string
  ipAddress: string
  cidr: number
  adminUp: boolean
}

export interface SwitchPort {
  id: string
  name: string
  vlanId: number
  adminUp: boolean
}

export interface CliHistoryEntry {
  id: string
  command: string
  output: string
  isError?: boolean
}

export type PCNodeData = {
  label: string
  deviceType: "PC"
  interfaces: [DeviceInterface]
  defaultGateway: string
  cliHistory: CliHistoryEntry[]
  [key: string]: unknown
}

export type SwitchNodeData = {
  label: string
  deviceType: "SWITCH"
  ports: SwitchPort[]
  cliHistory: CliHistoryEntry[]
  [key: string]: unknown
}

export type RouterNodeData = {
  label: string
  deviceType: "ROUTER"
  interfaces: DeviceInterface[]
  cliHistory: CliHistoryEntry[]
  [key: string]: unknown
}

export type TopologyNodeData = PCNodeData | SwitchNodeData | RouterNodeData

export type TopologyNode = Node<TopologyNodeData, TopologyNodeType>

export type LinkStatus = "up" | "down"

export type TopologyEdgeData = {
  status: LinkStatus
  [key: string]: unknown
}

export type TopologyEdge = Edge<TopologyEdgeData>

export type SelectedElement =
  | { kind: "node"; id: string }
  | { kind: "edge"; id: string }
  | null
