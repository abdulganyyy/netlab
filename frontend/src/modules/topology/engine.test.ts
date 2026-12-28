import { describe, expect, it } from "vitest"
import { executeCliCommand, isIpInSubnet, simulatePing } from "./engine"
import type {
  PCNodeData,
  RouterNodeData,
  SwitchNodeData,
  TopologyEdge,
  TopologyNode,
} from "./types"

function makePc(
  id: string,
  label: string,
  ipAddress: string,
  cidr = 24,
  defaultGateway = "192.168.1.1",
  adminUp = true
): TopologyNode {
  const data: PCNodeData = {
    label,
    deviceType: "PC",
    interfaces: [
      {
        id: "eth0",
        name: "eth0",
        ipAddress,
        cidr,
        adminUp,
      },
    ],
    defaultGateway,
    cliHistory: [],
  }

  return {
    id,
    type: "pcNode",
    position: { x: 0, y: 0 },
    data,
  }
}

function makeSwitch(
  id: string,
  label: string,
  vlanOverrides: Record<string, { vlanId?: number; adminUp?: boolean }> = {}
): TopologyNode {
  const portNames = ["fa0/1", "fa0/2", "fa0/3", "fa0/4"]
  const data: SwitchNodeData = {
    label,
    deviceType: "SWITCH",
    ports: portNames.map((name) => ({
      id: name,
      name,
      vlanId: vlanOverrides[name]?.vlanId ?? 1,
      adminUp: vlanOverrides[name]?.adminUp ?? true,
    })),
    cliHistory: [],
  }

  return {
    id,
    type: "switchNode",
    position: { x: 100, y: 0 },
    data,
  }
}

function makeRouter(
  id: string,
  label: string,
  gi0Ip: string,
  gi0Cidr = 24,
  gi1Ip = "192.168.2.1",
  gi1Cidr = 24,
  gi0Up = true,
  gi1Up = true
): TopologyNode {
  const data: RouterNodeData = {
    label,
    deviceType: "ROUTER",
    interfaces: [
      {
        id: "gi0/0",
        name: "gi0/0",
        ipAddress: gi0Ip,
        cidr: gi0Cidr,
        adminUp: gi0Up,
      },
      {
        id: "gi0/1",
        name: "gi0/1",
        ipAddress: gi1Ip,
        cidr: gi1Cidr,
        adminUp: gi1Up,
      },
    ],
    cliHistory: [],
  }

  return {
    id,
    type: "routerNode",
    position: { x: 200, y: 0 },
    data,
  }
}

function makeEdge(
  id: string,
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string,
  status: "up" | "down" = "up"
): TopologyEdge {
  return {
    id,
    source,
    sourceHandle,
    target,
    targetHandle,
    data: { status },
  }
}

describe("isIpInSubnet", () => {
  it("mengembalikan true untuk dua IP pada subnet /24 yang sama", () => {
    expect(isIpInSubnet("192.168.1.10", 24, "192.168.1.250")).toBe(true)
  })

  it("mengembalikan false untuk dua IP pada blok /26 yang berbeda", () => {
    expect(isIpInSubnet("192.168.1.10", 26, "192.168.1.70")).toBe(false)
  })
})

describe("simulatePing - Layer 2 (Same Subnet)", () => {
  it("berhasil ping antar dua PC dalam satu subnet melalui Switch", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24),
      makeSwitch("sw-1", "SW-1"),
      makePc("pc-2", "PC-2", "192.168.1.20", 24),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "sw-1", "fa0/1", "up"),
      makeEdge("e2", "sw-1", "fa0/2", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.1.20")
    expect(result.success).toBe(true)
    expect(result.ttl).toBe(64)
    expect(result.hops).toEqual(["PC-1", "SW-1", "PC-2"])
  })

  it("berhasil ping bahkan jika kabel di React Flow ditarik terbalik (undirected)", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24),
      makePc("pc-2", "PC-2", "192.168.1.20", 24),
    ]
    const edges = [makeEdge("e1", "pc-2", "eth0", "pc-1", "eth0", "up")]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.1.20")
    expect(result.success).toBe(true)
    expect(result.hops).toEqual(["PC-1", "PC-2"])
  })

  it("gagal dengan diagnostik jelas saat kabel putus (status down)", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24),
      makeSwitch("sw-1", "SW-1"),
      makePc("pc-2", "PC-2", "192.168.1.20", 24),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "sw-1", "fa0/1", "down"),
      makeEdge("e2", "sw-1", "fa0/2", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.1.20")
    expect(result.success).toBe(false)
    expect(result.diagnostic).toContain("DOWN")
  })

  it("gagal dengan diagnostik isolasi VLAN saat port Switch berbeda VLAN", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24),
      makeSwitch("sw-1", "SW-1", {
        "fa0/1": { vlanId: 10 },
        "fa0/2": { vlanId: 20 },
      }),
      makePc("pc-2", "PC-2", "192.168.1.20", 24),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "sw-1", "fa0/1", "up"),
      makeEdge("e2", "sw-1", "fa0/2", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.1.20")
    expect(result.success).toBe(false)
    expect(result.diagnostic).toContain("VLAN")
  })

  it("gagal dengan pesan IP Conflict jika ada dua perangkat memakai IP sama", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24),
      makeSwitch("sw-1", "SW-1"),
      makePc("pc-2", "PC-2", "192.168.1.10", 24),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "sw-1", "fa0/1", "up"),
      makeEdge("e2", "sw-1", "fa0/2", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.1.10")
    expect(result.success).toBe(false)
    expect(result.statusLine).toContain("conflict")
  })
})

describe("simulatePing - Layer 3 (Inter-Subnet via Router)", () => {
  it("berhasil ping beda subnet melewati Switch dan Router dengan TTL berkurang menjadi 63", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24, "192.168.1.1"),
      makeSwitch("sw-1", "SW-1"),
      makeRouter("r-1", "R-1", "192.168.1.1", 24, "192.168.2.1", 24),
      makeSwitch("sw-2", "SW-2"),
      makePc("pc-2", "PC-2", "192.168.2.20", 24, "192.168.2.1"),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "sw-1", "fa0/1", "up"),
      makeEdge("e2", "sw-1", "fa0/2", "r-1", "gi0/0", "up"),
      makeEdge("e3", "r-1", "gi0/1", "sw-2", "fa0/1", "up"),
      makeEdge("e4", "sw-2", "fa0/2", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.2.20")
    expect(result.success).toBe(true)
    expect(result.ttl).toBe(63)
    expect(result.hops).toEqual(["PC-1", "SW-1", "R-1", "SW-2", "PC-2"])
  })

  it("gagal saat beda subnet tetapi PC tidak memiliki Default Gateway", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24, ""),
      makeSwitch("sw-1", "SW-1"),
      makePc("pc-2", "PC-2", "192.168.2.20", 24, "192.168.2.1"),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "sw-1", "fa0/1", "up"),
      makeEdge("e2", "sw-1", "fa0/2", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.2.20")
    expect(result.success).toBe(false)
    expect(result.statusLine).toBe("Destination host unreachable.")
    expect(result.diagnostic).toContain("Default Gateway")
  })

  it("gagal saat interface tujuan Router dalam kondisi administratively down", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24, "192.168.1.1"),
      makeRouter("r-1", "R-1", "192.168.1.1", 24, "192.168.2.1", 24, true, false),
      makePc("pc-2", "PC-2", "192.168.2.20", 24, "192.168.2.1"),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "r-1", "gi0/0", "up"),
      makeEdge("e2", "r-1", "gi0/1", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.2.20")
    expect(result.success).toBe(false)
    expect(result.statusLine).toBe("Destination net unreachable.")
  })

  it("gagal saat PC tujuan beda subnet belum mengatur Default Gateway untuk jalur balik", () => {
    const nodes = [
      makePc("pc-1", "PC-1", "192.168.1.10", 24, "192.168.1.1"),
      makeRouter("r-1", "R-1", "192.168.1.1", 24, "192.168.2.1", 24),
      makePc("pc-2", "PC-2", "192.168.2.20", 24, ""),
    ]
    const edges = [
      makeEdge("e1", "pc-1", "eth0", "r-1", "gi0/0", "up"),
      makeEdge("e2", "r-1", "gi0/1", "pc-2", "eth0", "up"),
    ]

    const result = simulatePing(nodes, edges, "pc-1", "192.168.2.20")
    expect(result.success).toBe(false)
    expect(result.diagnostic).toContain("jalur balik")
  })
})

describe("executeCliCommand", () => {
  const nodes = [
    makePc("pc-1", "PC-1", "192.168.1.10", 24, "192.168.1.1"),
    makeSwitch("sw-1", "SW-1"),
    makeRouter("r-1", "R-1", "192.168.1.1", 24, "192.168.2.1", 24),
  ]
  const edges = [makeEdge("e1", "pc-1", "eth0", "sw-1", "fa0/1", "up")]

  it("mendukung help, clear, ipconfig, show ip interface brief, dan show vlan brief", () => {
    const helpRes = executeCliCommand(nodes, edges, "pc-1", "help")
    expect(helpRes.isError).toBe(false)
    expect(helpRes.output).toContain("ipconfig")

    const clearRes = executeCliCommand(nodes, edges, "pc-1", "clear")
    expect(clearRes.action).toBe("clear")

    const ipconfigRes = executeCliCommand(nodes, edges, "pc-1", "ipconfig")
    expect(ipconfigRes.isError).toBe(false)
    expect(ipconfigRes.output).toContain("192.168.1.10")
    expect(ipconfigRes.output).toContain("255.255.255.0")
    expect(ipconfigRes.output).toContain("Connected")

    const routerRes = executeCliCommand(
      nodes,
      edges,
      "r-1",
      "show ip interface brief"
    )
    expect(routerRes.isError).toBe(false)
    expect(routerRes.output).toContain("gi0/0")
    expect(routerRes.output).toContain("192.168.2.1")

    const switchRes = executeCliCommand(nodes, edges, "sw-1", "show vlan brief")
    expect(switchRes.isError).toBe(false)
    expect(switchRes.output).toContain("fa0/1")
  })
})
