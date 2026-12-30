import { beforeEach, describe, expect, it } from "vitest"
import { executeCliCommand, simulatePing } from "./engine"
import { validateHostIpv4, validateOptionalIpv4 } from "./ipHelpers"
import { TOPOLOGY_PRESETS } from "./presets"
import { useTopologyStore } from "./store"
import type { DeviceInterface, PCNodeData, TopologyNode } from "./types"

function getPresetData(presetId: (typeof TOPOLOGY_PRESETS)[number]["id"]) {
  const preset = TOPOLOGY_PRESETS.find((item) => item.id === presetId)
  if (!preset) {
    throw new Error(`Preset ${presetId} tidak ditemukan`)
  }
  return {
    nodes: preset.createNodes(),
    edges: preset.createEdges(),
  }
}

function patchPc(
  nodes: TopologyNode[],
  nodeId: string,
  patch: {
    ipAddress?: string
    cidr?: number
    adminUp?: boolean
    defaultGateway?: string
  }
): TopologyNode[] {
  return nodes.map((node): TopologyNode => {
    if (node.id !== nodeId || node.data.deviceType !== "PC") {
      return node
    }
    const iface: DeviceInterface = {
      ...node.data.interfaces[0],
      ...(patch.ipAddress !== undefined ? { ipAddress: patch.ipAddress } : {}),
      ...(patch.cidr !== undefined ? { cidr: patch.cidr } : {}),
      ...(patch.adminUp !== undefined ? { adminUp: patch.adminUp } : {}),
    }
    const data: PCNodeData = {
      ...node.data,
      ...(patch.defaultGateway !== undefined
        ? { defaultGateway: patch.defaultGateway }
        : {}),
      interfaces: [iface],
    }
    return { ...node, data }
  })
}

describe("Studi Kasus Modul 2 - Mini-Topology & CLI Simulator", () => {
  beforeEach(() => {
    useTopologyStore.getState().loadPreset("default-same-subnet")
  })

  describe("Kasus 1 — Koneksi Normal (Happy Path)", () => {
    it("berhasil ping antar 2 PC di subnet yang sama lewat Switch dengan TTL=64", () => {
      const { nodes, edges } = getPresetData("default-same-subnet")

      const ipconfigRes = executeCliCommand(nodes, edges, "pc-1", "ipconfig")
      expect(ipconfigRes.isError).toBe(false)
      expect(ipconfigRes.output).toContain("Connected")
      expect(ipconfigRes.output).toContain("192.168.1.10")

      const pingRes = simulatePing(nodes, edges, "pc-1", "192.168.1.20")
      expect(pingRes.success).toBe(true)
      expect(pingRes.ttl).toBe(64)
      expect(pingRes.hops).toEqual(["PC-1", "SW-1", "PC-2"])

      const cliRes = executeCliCommand(nodes, edges, "pc-1", "ping 192.168.1.20")
      expect(cliRes.isError).toBe(false)
      expect(cliRes.output).toContain("Reply from 192.168.1.20: bytes=32 time<1ms TTL=64")
      expect(cliRes.output).toContain("Lost = 0 (0% loss)")
    })
  })

  describe("Kasus 2 — Masalah Fisik / Kabel Putus (Layer 1)", () => {
    it("gagal jika kabel PC-1 ke Switch dalam status DOWN", () => {
      const { nodes, edges } = getPresetData("lab-broken-cable")

      const result = simulatePing(nodes, edges, "pc-1", "192.168.1.20")
      expect(result.success).toBe(false)
      expect(result.statusLine).toBe("Request timed out.")
      expect(result.diagnostic).toContain("DOWN")
    })

    it("gagal jika kabel antara Switch dan PC-2 dihapus (tidak tersambung)", () => {
      const { nodes, edges } = getPresetData("default-same-subnet")
      const edgesWithoutPc2 = edges.filter((edge) => edge.id !== "edge-sw-1-pc-2")

      const result = simulatePing(nodes, edgesWithoutPc2, "pc-1", "192.168.1.20")
      expect(result.success).toBe(false)
      expect(result.statusLine).toBe("Request timed out.")
      expect(result.diagnostic).toContain("tidak ditemukan atau tidak terhubung")
    })

    it("gagal dengan Media disconnected jika interface PC-1 dimatikan (adminUp=false)", () => {
      const { nodes, edges } = getPresetData("default-same-subnet")
      const updatedNodes = patchPc(nodes, "pc-1", { adminUp: false })

      const ipconfigRes = executeCliCommand(updatedNodes, edges, "pc-1", "ipconfig")
      expect(ipconfigRes.output).toContain("Media Disconnected")

      const pingRes = simulatePing(updatedNodes, edges, "pc-1", "192.168.1.20")
      expect(pingRes.success).toBe(false)
      expect(pingRes.statusLine).toBe("Transmit failed: Media disconnected.")
    })

    it("berhasil kembali setelah kabel DOWN diperbaiki menjadi UP lewat store", () => {
      const store = useTopologyStore.getState()
      store.loadPreset("lab-broken-cable")

      store.runCliCommand("pc-1", "ping 192.168.1.20")
      let pc1 = useTopologyStore
        .getState()
        .nodes.find((node) => node.id === "pc-1")
      expect(pc1?.data.cliHistory[0]?.isError).toBe(true)

      store.toggleEdgeStatus("edge-pc-1-sw-1")
      store.runCliCommand("pc-1", "ping 192.168.1.20")
      pc1 = useTopologyStore
        .getState()
        .nodes.find((node) => node.id === "pc-1")
      expect(pc1?.data.cliHistory[1]?.isError).toBe(false)
      expect(pc1?.data.cliHistory[1]?.output).toContain("TTL=64")
    })
  })

  describe("Kasus 3 — Salah Subnet (Layer 3 tanpa Router)", () => {
    it("gagal dan menjelaskan beda subnet saat PC-1 (192.168.1.10/24) ping PC-2 (192.168.2.10/24) via Switch tanpa Router", () => {
      const { nodes, edges } = getPresetData("default-same-subnet")
      const updatedNodes = patchPc(nodes, "pc-2", { ipAddress: "192.168.2.10" })

      const result = simulatePing(updatedNodes, edges, "pc-1", "192.168.2.10")
      expect(result.success).toBe(false)
      expect(result.statusLine).toBe("Destination host unreachable.")
      expect(result.diagnostic?.toLowerCase()).toContain("subnet berbeda")
      expect(result.diagnostic).toContain("tanpa Router")
    })

    it("gagal jika defaultGateway PC-1 juga kosong saat beda subnet tanpa Router", () => {
      const { nodes, edges } = getPresetData("default-same-subnet")
      const updatedNodes = patchPc(
        patchPc(nodes, "pc-1", { defaultGateway: "" }),
        "pc-2",
        { ipAddress: "192.168.2.10" }
      )

      const result = simulatePing(updatedNodes, edges, "pc-1", "192.168.2.10")
      expect(result.success).toBe(false)
      expect(result.statusLine).toBe("Destination host unreachable.")
      expect(result.diagnostic).toContain("Beda subnet")
    })
  })

  describe("Kasus 4 — Edge Cases & Input Ngawur", () => {
    it("gagal dengan Invalid source IP ketika PC pengirim belum diatur IP-nya", () => {
      const store = useTopologyStore.getState()
      store.updateInterfaceConfig("pc-1", "eth0", { ipAddress: "" })

      const { nodes, edges } = useTopologyStore.getState()
      const pc1Data = nodes.find((n) => n.id === "pc-1")?.data as PCNodeData
      expect(pc1Data.interfaces[0].ipAddress).toBe("")

      const ipconfigRes = executeCliCommand(nodes, edges, "pc-1", "ipconfig")
      expect(ipconfigRes.output).toContain("(not set)")

      const pingRes = simulatePing(nodes, edges, "pc-1", "192.168.1.20")
      expect(pingRes.success).toBe(false)
      expect(pingRes.statusLine).toBe("Transmit failed: Invalid source IP.")
    })

    it("berhasil saat ping ke IP sendiri dan 127.0.0.1 meskipun tanpa kabel", () => {
      const { nodes } = getPresetData("default-same-subnet")

      const selfIpRes = simulatePing(nodes, [], "pc-1", "192.168.1.10")
      expect(selfIpRes.success).toBe(true)
      expect(selfIpRes.ttl).toBe(64)
      expect(selfIpRes.hops).toEqual(["PC-1"])

      const loopbackRes = simulatePing(nodes, [], "pc-1", "127.0.0.1")
      expect(loopbackRes.success).toBe(true)
      expect(loopbackRes.ttl).toBe(64)
    })

    it("gagal Request timed out saat ping ke IP yang tidak dipakai perangkat mana pun", () => {
      const { nodes, edges } = getPresetData("default-same-subnet")

      const result = simulatePing(nodes, edges, "pc-1", "192.168.1.99")
      expect(result.success).toBe(false)
      expect(result.statusLine).toBe("Request timed out.")
      expect(result.outputLines.join("\n")).toContain("100% loss")
    })

    it("menangani perintah CLI yang salah, argumen ping kosong, perintah salah device, dan IP ping tidak valid", () => {
      const { nodes, edges } = getPresetData("default-same-subnet")

      const unknownCmd = executeCliCommand(nodes, edges, "pc-1", "traceroute 192.168.1.20")
      expect(unknownCmd.isError).toBe(true)
      expect(unknownCmd.output).toContain("Perintah tidak dikenali")

      const missingTarget = executeCliCommand(nodes, edges, "pc-1", "ping")
      expect(missingTarget.isError).toBe(true)
      expect(missingTarget.output).toContain("Penggunaan: ping <target-ip>")

      const wrongDeviceCmd = executeCliCommand(nodes, edges, "pc-1", "show vlan brief")
      expect(wrongDeviceCmd.isError).toBe(true)
      expect(wrongDeviceCmd.output).toContain("Switch")

      const invalidPingIp = executeCliCommand(nodes, edges, "pc-1", "ping 999.1.1.1")
      expect(invalidPingIp.isError).toBe(true)
      expect(invalidPingIp.output).toContain("Invalid target IP address.")
      expect(invalidPingIp.output).toContain("999")
    })

    it("menolak format IP tidak valid pada validasi panel konfigurasi", () => {
      const invalid999 = validateOptionalIpv4("999.1.1.1")
      expect(invalid999.valid).toBe(false)

      const leadingZero = validateOptionalIpv4("192.168.01.10")
      expect(leadingZero.valid).toBe(false)

      const nonNumeric = validateOptionalIpv4("abc.def.1.1")
      expect(nonNumeric.valid).toBe(false)

      const incomplete = validateOptionalIpv4("192.168.1")
      expect(incomplete.valid).toBe(false)

      const empty = validateOptionalIpv4("   ")
      expect(empty).toEqual({ valid: true, normalizedIp: "" })

      const validTrimmed = validateOptionalIpv4(" 192.168.1.50 ")
      expect(validTrimmed).toEqual({ valid: true, normalizedIp: "192.168.1.50" })
    })

    it("menolak Network ID dan Broadcast Address untuk prefix < /31 serta mengizinkan /31", () => {
      const networkId24 = validateHostIpv4("192.168.1.0", 24)
      expect(networkId24.valid).toBe(false)
      if (!networkId24.valid) {
        expect(networkId24.error).toContain("Network ID")
      }

      const broadcast24 = validateHostIpv4("192.168.1.255", 24)
      expect(broadcast24.valid).toBe(false)
      if (!broadcast24.valid) {
        expect(broadcast24.error).toContain("Broadcast Address")
      }

      const networkId26 = validateHostIpv4("192.168.1.64", 26)
      expect(networkId26.valid).toBe(false)

      const validHost26 = validateHostIpv4("192.168.1.65", 26)
      expect(validHost26).toEqual({ valid: true, normalizedIp: "192.168.1.65" })

      const p2p31 = validateHostIpv4("10.0.0.0", 31)
      expect(p2p31).toEqual({ valid: true, normalizedIp: "10.0.0.0" })

      const { nodes, edges } = getPresetData("default-same-subnet")
      const invalidSourceNodes = patchPc(nodes, "pc-1", {
        ipAddress: "192.168.1.64",
        cidr: 26,
      })
      const pingRes = simulatePing(invalidSourceNodes, edges, "pc-1", "192.168.1.20")
      expect(pingRes.success).toBe(false)
      expect(pingRes.statusLine).toBe("Transmit failed: Invalid source IP.")
      expect(pingRes.diagnostic).toContain("Network ID")
    })

    it("menaikkan resetVersion pada store saat resetTopology atau loadPreset dipanggil", () => {
      const initialVersion = useTopologyStore.getState().resetVersion
      useTopologyStore.getState().resetTopology()
      expect(useTopologyStore.getState().resetVersion).toBe(initialVersion + 1)

      useTopologyStore.getState().loadPreset("inter-subnet-router")
      expect(useTopologyStore.getState().resetVersion).toBe(initialVersion + 2)
    })
  })

  describe("Kasus 5 — Beda Subnet Lewat Router", () => {
    it("berhasil ping beda subnet dengan Default Gateway benar dan TTL berkurang menjadi 63", () => {
      const { nodes, edges } = getPresetData("inter-subnet-router")

      const result = simulatePing(nodes, edges, "pc-1", "192.168.2.20")
      expect(result.success).toBe(true)
      expect(result.ttl).toBe(63)
      expect(result.hops).toEqual(["PC-1", "SW-1", "R-1", "SW-2", "PC-2"])
    })

    it("berhasil ping ke IP interface seberang milik Router (gi0/1: 192.168.2.1)", () => {
      const { nodes, edges } = getPresetData("inter-subnet-router")

      const result = simulatePing(nodes, edges, "pc-1", "192.168.2.1")
      expect(result.success).toBe(true)
      expect(result.ttl).toBe(63)
      expect(result.hops).toEqual(["PC-1", "SW-1", "R-1"])
    })

    it("gagal jika Default Gateway PC pengirim kosong", () => {
      const { nodes, edges } = getPresetData("lab-missing-gateway")

      const result = simulatePing(nodes, edges, "pc-1", "192.168.2.20")
      expect(result.success).toBe(false)
      expect(result.statusLine).toBe("Destination host unreachable.")
      expect(result.diagnostic).toContain("Default Gateway")
    })

    it("gagal jika Default Gateway PC pengirim salah subnet atau tidak ada di Router", () => {
      const { nodes, edges } = getPresetData("inter-subnet-router")

      const wrongSubnetGwNodes = patchPc(nodes, "pc-1", {
        defaultGateway: "192.168.99.1",
      })
      const resWrongSubnet = simulatePing(
        wrongSubnetGwNodes,
        edges,
        "pc-1",
        "192.168.2.20"
      )
      expect(resWrongSubnet.success).toBe(false)
      expect(resWrongSubnet.statusLine).toBe("Destination host unreachable.")
      expect(resWrongSubnet.diagnostic).toContain("tidak berada dalam satu subnet")

      const nonExistentGwNodes = patchPc(nodes, "pc-1", {
        defaultGateway: "192.168.1.99",
      })
      const resMissingGw = simulatePing(
        nonExistentGwNodes,
        edges,
        "pc-1",
        "192.168.2.20"
      )
      expect(resMissingGw.success).toBe(false)
      expect(resMissingGw.statusLine).toBe("Destination host unreachable.")
      expect(resMissingGw.diagnostic).toContain("tidak dapat dijangkau")
    })

    it("gagal jika Default Gateway PC tujuan salah atau kosong (jalur balik gagal)", () => {
      const { nodes, edges } = getPresetData("inter-subnet-router")
      const wrongTargetGwNodes = patchPc(nodes, "pc-2", {
        defaultGateway: "192.168.2.99",
      })

      const result = simulatePing(
        wrongTargetGwNodes,
        edges,
        "pc-1",
        "192.168.2.20"
      )
      expect(result.success).toBe(false)
      expect(result.statusLine).toBe("Request timed out.")
      expect(result.diagnostic).toContain("jalur balik")
    })
  })
})
