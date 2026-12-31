import { EdgeChangeset, NodeChangeset } from "@xyflow/react"
import { beforeEach, describe, expect, it } from "vitest"
import { useTopologyStore } from "./store"
import type { TopologyEdge, TopologyNode } from "./types"

describe("useTopologyStore UX & connection invariants", () => {
  beforeEach(() => {
    useTopologyStore.getState().loadPreset("default-same-subnet")
  })

  it("menolak pemasangan kabel kedua ke port switch atau PC yang sudah terpakai", () => {
    const store = useTopologyStore.getState()
    store.addDevice("PC")
    const latestNodes = useTopologyStore.getState().nodes
    const addedPc = latestNodes.find((node) => node.data.label === "PC-3")
    expect(addedPc).toBeDefined()

    const initialEdgeCount = useTopologyStore.getState().edges.length

    // Port fa0/1 pada sw-1 sudah dipakai oleh pc-1 pada preset default
    useTopologyStore.getState().onConnect({
      source: addedPc!.id,
      sourceHandle: "eth0",
      target: "sw-1",
      targetHandle: "fa0/1",
    })

    expect(useTopologyStore.getState().edges).toHaveLength(initialEdgeCount)
    expect(useTopologyStore.getState().connectionError).toContain("SW-1 (fa0/1)")

    // Menyambungkan ke port fa0/3 yang masih kosong harus berhasil dan menghapus pesan error
    useTopologyStore.getState().onConnect({
      source: addedPc!.id,
      sourceHandle: "eth0",
      target: "sw-1",
      targetHandle: "fa0/3",
    })

    expect(useTopologyStore.getState().edges).toHaveLength(initialEdgeCount + 1)
    expect(useTopologyStore.getState().connectionError).toBeNull()

    // Port eth0 pada PC-3 kini terpakai sehingga tidak boleh dipasang kabel lagi
    useTopologyStore.getState().onConnect({
      source: addedPc!.id,
      sourceHandle: "eth0",
      target: "sw-1",
      targetHandle: "fa0/4",
    })

    expect(useTopologyStore.getState().edges).toHaveLength(initialEdgeCount + 1)
    expect(useTopologyStore.getState().connectionError).toContain("PC-3 (eth0)")
  })

  it("menempatkan perangkat baru pada koordinat yang tidak saling menumpuk", () => {
    const store = useTopologyStore.getState()
    store.addDevice("PC")
    store.addDevice("PC")
    store.addDevice("SWITCH")
    store.addDevice("ROUTER")

    const { nodes } = useTopologyStore.getState()
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const dx = Math.abs(nodes[i].position.x - nodes[j].position.x)
        const dy = Math.abs(nodes[i].position.y - nodes[j].position.y)
        const overlaps = dx < 195 && dy < 100
        expect(overlaps).toBe(false)
      }
    }
  })

  it("menyelaraskan selectedElement saat seleksi berubah lewat React Flow onNodesChange/onEdgesChange (keyboard nav)", () => {
    useTopologyStore.getState().onNodesChange(
      new NodeChangeset<TopologyNode>([
        { type: "select", id: "pc-1", selected: false },
        { type: "select", id: "pc-2", selected: true },
      ])
    )

    expect(useTopologyStore.getState().selectedElement).toEqual({
      kind: "node",
      id: "pc-2",
    })

    // Simulasikan pindah seleksi ke kabel walau callback node deselect datang belakangan
    useTopologyStore.getState().onEdgesChange(
      new EdgeChangeset<TopologyEdge>([
        { type: "select", id: "edge-pc-1-sw-1", selected: true },
      ])
    )
    useTopologyStore.getState().onNodesChange(
      new NodeChangeset<TopologyNode>([
        { type: "select", id: "pc-2", selected: false },
      ])
    )

    expect(useTopologyStore.getState().selectedElement).toEqual({
      kind: "edge",
      id: "edge-pc-1-sw-1",
    })
  })
})
