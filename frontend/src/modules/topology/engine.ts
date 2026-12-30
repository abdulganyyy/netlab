import {
  cidrToMaskLong,
  ipToLong,
  validateIpv4,
} from "../subnetting/calculator"
import { cidrToSubnetMask, findIpConflicts, validateHostIpv4 } from "./ipHelpers"
import type {
  DeviceInterface,
  PCNodeData,
  RouterNodeData,
  SwitchNodeData,
  TopologyEdge,
  TopologyNode,
} from "./types"

export interface PingSimulationResult {
  success: boolean
  targetIp: string
  ttl: number | null
  hops: string[]
  statusLine: string
  diagnostic: string | null
  outputLines: string[]
}

export interface CliExecutionResult {
  action: "append" | "clear"
  output: string
  isError: boolean
}

interface L2ReachedEndpoint {
  node: TopologyNode
  portId: string
  hops: string[]
}

interface L2DiscoveryResult {
  endpoints: L2ReachedEndpoint[]
  hasAnyUpLinkFromSource: boolean
  blockedByVlan: boolean
  encounteredDownLink: boolean
}

/**
 * Mengecek apakah targetIp berada di subnet yang sama dengan sourceIp/sourceCidr.
 */
export function isIpInSubnet(
  sourceIp: string,
  sourceCidr: number,
  targetIp: string
): boolean {
  const srcValidation = validateIpv4(sourceIp)
  const dstValidation = validateIpv4(targetIp)
  if (!srcValidation.valid || !dstValidation.valid) {
    return false
  }

  const mask = cidrToMaskLong(sourceCidr)
  const srcNet = (ipToLong(srcValidation.normalizedIp) & mask) >>> 0
  const dstNet = (ipToLong(dstValidation.normalizedIp) & mask) >>> 0
  return srcNet === dstNet
}

function getEdgeConnectedPort(
  edge: TopologyEdge,
  nodeId: string
): { localPortId: string | null; remoteNodeId: string; remotePortId: string | null } | null {
  if (edge.source === nodeId) {
    return {
      localPortId: edge.sourceHandle ?? null,
      remoteNodeId: edge.target,
      remotePortId: edge.targetHandle ?? null,
    }
  }
  if (edge.target === nodeId) {
    return {
      localPortId: edge.targetHandle ?? null,
      remoteNodeId: edge.source,
      remotePortId: edge.sourceHandle ?? null,
    }
  }
  return null
}

function isNodePortAdminUp(node: TopologyNode, portId: string | null): boolean {
  if (node.data.deviceType === "PC") {
    const iface = (node.data as PCNodeData).interfaces[0]
    if (!iface) return false
    if (portId && iface.id !== portId) return false
    return iface.adminUp
  }

  if (node.data.deviceType === "ROUTER") {
    const interfaces = (node.data as RouterNodeData).interfaces
    const iface = portId
      ? interfaces.find((item) => item.id === portId)
      : interfaces[0]
    return iface?.adminUp ?? false
  }

  const ports = (node.data as SwitchNodeData).ports
  const port = portId ? ports.find((item) => item.id === portId) : ports[0]
  return port?.adminUp ?? false
}

/**
 * Menelusuri seluruh endpoint L2 yang dapat dijangkau dari (startNodeId, startPortId)
 * melewati kabel `up`, port `adminUp`, dan Switch dengan kecocokan VLAN ID.
 */
function discoverL2ReachableEndpoints(
  nodes: TopologyNode[],
  edges: TopologyEdge[],
  startNodeId: string,
  startPortId: string
): L2DiscoveryResult {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]))
  const startNode = nodeMap.get(startNodeId)

  if (!startNode || !isNodePortAdminUp(startNode, startPortId)) {
    return {
      endpoints: [],
      hasAnyUpLinkFromSource: false,
      blockedByVlan: false,
      encounteredDownLink: false,
    }
  }

  const endpoints: L2ReachedEndpoint[] = []
  const visitedSwitchPorts = new Set<string>()
  const visitedEndpoints = new Set<string>()
  let hasAnyUpLinkFromSource = false
  let blockedByVlan = false
  let encounteredDownLink = false

  type QueueItem = {
    nodeId: string
    portId: string
    hops: string[]
  }

  const queue: QueueItem[] = [
    { nodeId: startNodeId, portId: startPortId, hops: [startNode.data.label] },
  ]

  while (queue.length > 0) {
    const current = queue.shift()!
    const currentNode = nodeMap.get(current.nodeId)
    if (!currentNode) continue

    for (const edge of edges) {
      const link = getEdgeConnectedPort(edge, current.nodeId)
      if (!link) continue

      if (link.localPortId && link.localPortId !== current.portId) {
        continue
      }

      if ((edge.data?.status ?? "up") === "down") {
        encounteredDownLink = true
        continue
      }

      if (current.nodeId === startNodeId) {
        hasAnyUpLinkFromSource = true
      }

      const remoteNode = nodeMap.get(link.remoteNodeId)
      if (!remoteNode) continue

      const remotePortId =
        link.remotePortId ??
        (remoteNode.data.deviceType === "PC"
          ? "eth0"
          : remoteNode.data.deviceType === "ROUTER"
            ? (remoteNode.data as RouterNodeData).interfaces[0]?.id ?? "gi0/0"
            : (remoteNode.data as SwitchNodeData).ports[0]?.id ?? "fa0/1")

      if (!isNodePortAdminUp(remoteNode, remotePortId)) {
        encounteredDownLink = true
        continue
      }

      if (remoteNode.data.deviceType === "SWITCH") {
        const switchData = remoteNode.data as SwitchNodeData
        const ingressPort = switchData.ports.find(
          (port) => port.id === remotePortId
        )
        if (!ingressPort) continue

        for (const egressPort of switchData.ports) {
          if (egressPort.id === ingressPort.id) continue
          if (!egressPort.adminUp) {
            encounteredDownLink = true
            continue
          }
          if (egressPort.vlanId !== ingressPort.vlanId) {
            // Cek apakah ada kabel aktif di port VLAN berbeda
            const hasCableOnOtherVlan = edges.some((candidateEdge) => {
              const candidateLink = getEdgeConnectedPort(
                candidateEdge,
                remoteNode.id
              )
              return (
                candidateLink !== null &&
                candidateLink.localPortId === egressPort.id &&
                (candidateEdge.data?.status ?? "up") === "up"
              )
            })
            if (hasCableOnOtherVlan) {
              blockedByVlan = true
            }
            continue
          }

          const visitKey = `${remoteNode.id}:${egressPort.id}`
          if (visitedSwitchPorts.has(visitKey)) continue
          visitedSwitchPorts.add(visitKey)

          queue.push({
            nodeId: remoteNode.id,
            portId: egressPort.id,
            hops: [...current.hops, remoteNode.data.label],
          })
        }
        continue
      }

      const endpointKey = `${remoteNode.id}:${remotePortId}`
      if (visitedEndpoints.has(endpointKey)) continue
      visitedEndpoints.add(endpointKey)

      endpoints.push({
        node: remoteNode,
        portId: remotePortId,
        hops: [...current.hops, remoteNode.data.label],
      })
    }
  }

  return {
    endpoints,
    hasAnyUpLinkFromSource,
    blockedByVlan,
    encounteredDownLink,
  }
}

function getEndpointInterface(
  node: TopologyNode,
  portId: string
): DeviceInterface | undefined {
  if (node.data.deviceType === "PC") {
    return (node.data as PCNodeData).interfaces[0]
  }
  if (node.data.deviceType === "ROUTER") {
    return (node.data as RouterNodeData).interfaces.find(
      (iface) => iface.id === portId
    )
  }
  return undefined
}

function formatPingOutput(
  targetIp: string,
  success: boolean,
  statusLine: string,
  ttl: number | null,
  diagnostic: string | null
): string[] {
  const lines = [`Pinging ${targetIp} with 32 bytes of data:`]

  if (success && ttl !== null) {
    for (let i = 0; i < 4; i += 1) {
      lines.push(`Reply from ${targetIp}: bytes=32 time<1ms TTL=${ttl}`)
    }
    lines.push("")
    lines.push(`Ping statistics for ${targetIp}:`)
    lines.push("    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss)")
    return lines
  }

  lines.push(statusLine)
  if (diagnostic) {
    lines.push(`Diagnostik: ${diagnostic}`)
  }
  lines.push("")
  lines.push(`Ping statistics for ${targetIp}:`)
  lines.push("    Packets: Sent = 4, Received = 0, Lost = 4 (100% loss)")
  return lines
}

function buildPingFailure(
  targetIp: string,
  statusLine: string,
  diagnostic: string,
  hops: string[] = []
): PingSimulationResult {
  return {
    success: false,
    targetIp,
    ttl: null,
    hops,
    statusLine,
    diagnostic,
    outputLines: formatPingOutput(targetIp, false, statusLine, null, diagnostic),
  }
}

function buildPingSuccess(
  targetIp: string,
  ttl: number,
  hops: string[]
): PingSimulationResult {
  const statusLine = `Reply from ${targetIp}: bytes=32 time<1ms TTL=${ttl}`
  return {
    success: true,
    targetIp,
    ttl,
    hops,
    statusLine,
    diagnostic: null,
    outputLines: formatPingOutput(targetIp, true, statusLine, ttl, null),
  }
}

function findBestMatchingRouterInterface(
  router: TopologyNode,
  targetIp: string
): DeviceInterface | undefined {
  if (router.data.deviceType !== "ROUTER") return undefined
  const candidates = (router.data as RouterNodeData).interfaces.filter(
    (iface) =>
      iface.adminUp &&
      validateIpv4(iface.ipAddress).valid &&
      isIpInSubnet(iface.ipAddress, iface.cidr, targetIp)
  )
  if (candidates.length === 0) return undefined
  candidates.sort((a, b) => b.cidr - a.cidr)
  return candidates[0]
}

/**
 * Mensimulasikan pengiriman paket ICMP `ping` dari perangkat asal ke `rawTargetIp`.
 * Mengecek validitas IP, status interface/kabel fisik (L1/L2), VLAN Switch, dan routing L3 antar-subnet.
 */
export function simulatePing(
  nodes: TopologyNode[],
  edges: TopologyEdge[],
  sourceNodeId: string,
  rawTargetIp: string
): PingSimulationResult {
  const targetValidation = validateIpv4(rawTargetIp)
  if (!targetValidation.valid) {
    return buildPingFailure(
      rawTargetIp,
      "Invalid target IP address.",
      targetValidation.error
    )
  }

  const targetIp = targetValidation.normalizedIp
  const sourceNode = nodes.find((node) => node.id === sourceNodeId)
  if (!sourceNode) {
    return buildPingFailure(
      targetIp,
      "Transmit failed.",
      "Perangkat pengirim tidak ditemukan di topologi."
    )
  }

  if (sourceNode.data.deviceType === "SWITCH") {
    return buildPingFailure(
      targetIp,
      "Command not supported on Switch.",
      "Switch Layer 2 pada simulasi ini tidak memiliki IP interface untuk menjalankan ping."
    )
  }

  if (targetIp === "127.0.0.1") {
    return buildPingSuccess(targetIp, 64, [sourceNode.data.label])
  }

  const conflicts = findIpConflicts(nodes)
  if (conflicts.has(targetIp)) {
    const owners = conflicts.get(targetIp) ?? []
    return buildPingFailure(
      targetIp,
      "Transmit failed: IP address conflict.",
      `IP tujuan ${targetIp} dipakai ganda oleh ${owners.join(" dan ")}.`
    )
  }

  // Cek self-ping pada interface aktif milik pengirim
  const ownActiveInterfaces = sourceNode.data.interfaces.filter(
    (iface) => iface.adminUp && validateIpv4(iface.ipAddress).valid
  )
  if (ownActiveInterfaces.some((iface) => iface.ipAddress === targetIp)) {
    return buildPingSuccess(targetIp, 64, [sourceNode.data.label])
  }

  // Jika pengirim adalah Router, langsung cari interface keluar untuk subnet tujuan
  if (sourceNode.data.deviceType === "ROUTER") {
    const outIface = findBestMatchingRouterInterface(sourceNode, targetIp)
    if (!outIface) {
      return buildPingFailure(
        targetIp,
        "Destination net unreachable.",
        `Router ${sourceNode.data.label} tidak memiliki interface aktif yang satu subnet dengan ${targetIp}.`,
        [sourceNode.data.label]
      )
    }

    if (conflicts.has(outIface.ipAddress)) {
      return buildPingFailure(
        targetIp,
        "Transmit failed: IP address conflict.",
        `Interface ${outIface.name} memiliki IP conflict (${outIface.ipAddress}).`
      )
    }

    const discovery = discoverL2ReachableEndpoints(
      nodes,
      edges,
      sourceNode.id,
      outIface.id
    )

    if (!discovery.hasAnyUpLinkFromSource) {
      return buildPingFailure(
        targetIp,
        "Transmit failed: Link is down.",
        `Interface ${outIface.name} pada ${sourceNode.data.label} tidak terhubung ke kabel yang aktif (UP).`,
        [sourceNode.data.label]
      )
    }

    const matchedEndpoint = discovery.endpoints.find((ep) => {
      const epIface = getEndpointInterface(ep.node, ep.portId)
      return epIface?.adminUp && epIface.ipAddress === targetIp
    })

    if (!matchedEndpoint) {
      const reason = discovery.blockedByVlan
        ? "Paket terblokir isolasi VLAN berbeda pada Switch."
        : discovery.encounteredDownLink
          ? "Ada kabel atau port dalam kondisi DOWN di jalur menuju tujuan."
          : `Host ${targetIp} tidak ditemukan pada segmen jaringan ${outIface.name}.`
      return buildPingFailure(targetIp, "Request timed out.", reason, [
        sourceNode.data.label,
      ])
    }

    const targetIface = getEndpointInterface(
      matchedEndpoint.node,
      matchedEndpoint.portId
    )
    if (
      targetIface &&
      !isIpInSubnet(targetIface.ipAddress, targetIface.cidr, outIface.ipAddress)
    ) {
      return buildPingFailure(
        targetIp,
        "Request timed out.",
        `Subnet mask pada ${matchedEndpoint.node.data.label} (/${targetIface.cidr}) tidak cocok dengan subnet router ${outIface.ipAddress}.`,
        matchedEndpoint.hops
      )
    }

    return buildPingSuccess(targetIp, 64, matchedEndpoint.hops)
  }

  // Pengirim adalah PC
  const pcData = sourceNode.data as PCNodeData
  const pcIface = pcData.interfaces[0]
  if (!pcIface.adminUp) {
    return buildPingFailure(
      targetIp,
      "Transmit failed: Media disconnected.",
      `Interface ${pcIface.name} pada ${pcData.label} dalam kondisi DOWN.`
    )
  }

  const srcValidation = validateIpv4(pcIface.ipAddress)
  if (!srcValidation.valid) {
    return buildPingFailure(
      targetIp,
      "Transmit failed: Invalid source IP.",
      `IP pengirim pada ${pcData.label} belum valid (${srcValidation.error}).`
    )
  }

  const srcHostValidation = validateHostIpv4(
    srcValidation.normalizedIp,
    pcIface.cidr
  )
  if (!srcHostValidation.valid) {
    return buildPingFailure(
      targetIp,
      "Transmit failed: Invalid source IP.",
      `IP pengirim pada ${pcData.label} tidak valid: ${srcHostValidation.error}`
    )
  }

  if (conflicts.has(srcValidation.normalizedIp)) {
    const owners = conflicts.get(srcValidation.normalizedIp) ?? []
    return buildPingFailure(
      targetIp,
      "Transmit failed: IP address conflict.",
      `IP pengirim ${srcValidation.normalizedIp} bentrok dengan perangkat lain (${owners.join(", ")}).`
    )
  }

  const l2FromPc = discoverL2ReachableEndpoints(
    nodes,
    edges,
    sourceNode.id,
    pcIface.id
  )

  if (!l2FromPc.hasAnyUpLinkFromSource) {
    return buildPingFailure(
      targetIp,
      "Request timed out.",
      `Kabel pada ${pcData.label} (${pcIface.name}) tidak terhubung atau sedang DOWN.`
    )
  }

  const sameSubnetFromSource = isIpInSubnet(
    srcValidation.normalizedIp,
    pcIface.cidr,
    targetIp
  )

  // Kasus 1: Target berada di subnet yang sama (komunikasi Layer 2 langsung / via Switch)
  if (sameSubnetFromSource) {
    const matchedEndpoint = l2FromPc.endpoints.find((ep) => {
      const iface = getEndpointInterface(ep.node, ep.portId)
      return iface?.adminUp && iface.ipAddress === targetIp
    })

    if (!matchedEndpoint) {
      if (l2FromPc.blockedByVlan) {
        return buildPingFailure(
          targetIp,
          "Request timed out.",
          "Terhalang isolasi VLAN berbeda pada Switch (pastikan port berada di VLAN yang sama atau gunakan Router)."
        )
      }
      if (l2FromPc.encounteredDownLink) {
        return buildPingFailure(
          targetIp,
          "Request timed out.",
          "Kabel atau port pada jalur menuju tujuan terputus (DOWN)."
        )
      }
      return buildPingFailure(
        targetIp,
        "Request timed out.",
        `Host ${targetIp} tidak ditemukan atau tidak terhubung pada segmen L2 yang sama.`
      )
    }

    const targetIface = getEndpointInterface(
      matchedEndpoint.node,
      matchedEndpoint.portId
    )
    if (
      targetIface &&
      !isIpInSubnet(
        targetIface.ipAddress,
        targetIface.cidr,
        srcValidation.normalizedIp
      )
    ) {
      return buildPingFailure(
        targetIp,
        "Request timed out.",
        `Subnet mask tidak cocok: ${pcData.label} memakai /${pcIface.cidr} sedangkan ${matchedEndpoint.node.data.label} memakai /${targetIface.cidr}.`,
        matchedEndpoint.hops
      )
    }

    return buildPingSuccess(targetIp, 64, matchedEndpoint.hops)
  }

  // Kasus 2: Target berada di subnet berbeda -> butuh Default Gateway & Router
  const gwValidation = validateIpv4(pcData.defaultGateway)
  if (!gwValidation.valid) {
    return buildPingFailure(
      targetIp,
      "Destination host unreachable.",
      `Beda subnet (${srcValidation.normalizedIp}/${pcIface.cidr} -> ${targetIp}) dan Default Gateway pada ${pcData.label} belum diatur atau tidak valid.`
    )
  }

  const gatewayIp = gwValidation.normalizedIp
  const gatewayHostValidation = validateHostIpv4(gatewayIp, pcIface.cidr)
  if (!gatewayHostValidation.valid) {
    return buildPingFailure(
      targetIp,
      "Destination host unreachable.",
      `Default Gateway tidak valid: ${gatewayHostValidation.error}`
    )
  }

  if (!isIpInSubnet(srcValidation.normalizedIp, pcIface.cidr, gatewayIp)) {
    return buildPingFailure(
      targetIp,
      "Destination host unreachable.",
      `Beda subnet (${srcValidation.normalizedIp}/${pcIface.cidr} -> ${targetIp}), dan Default Gateway (${gatewayIp}) tidak berada dalam satu subnet dengan ${srcValidation.normalizedIp}/${pcIface.cidr}.`
    )
  }

  const gatewayEndpoint = l2FromPc.endpoints.find((ep) => {
    if (ep.node.data.deviceType !== "ROUTER") return false
    const iface = getEndpointInterface(ep.node, ep.portId)
    return iface?.adminUp && iface.ipAddress === gatewayIp
  })

  if (!gatewayEndpoint) {
    if (l2FromPc.blockedByVlan) {
      return buildPingFailure(
        targetIp,
        "Destination host unreachable.",
        `Beda subnet (${srcValidation.normalizedIp}/${pcIface.cidr} -> ${targetIp}), dan Default Gateway (${gatewayIp}) tidak terjangkau karena isolasi VLAN berbeda pada Switch.`
      )
    }

    const targetOnSameL2 = l2FromPc.endpoints.find((ep) => {
      const iface = getEndpointInterface(ep.node, ep.portId)
      return iface?.adminUp && iface.ipAddress === targetIp
    })

    if (targetOnSameL2) {
      return buildPingFailure(
        targetIp,
        "Destination host unreachable.",
        `Tujuan ${targetIp} berada di subnet berbeda dari ${srcValidation.normalizedIp}/${pcIface.cidr} (beda subnet pada segmen Switch yang sama tanpa Router). Paket dikirim ke Default Gateway (${gatewayIp}), namun gateway tidak dapat dijangkau.`
      )
    }

    return buildPingFailure(
      targetIp,
      "Destination host unreachable.",
      `Beda subnet (${srcValidation.normalizedIp}/${pcIface.cidr} -> ${targetIp}), tetapi Default Gateway (${gatewayIp}) tidak dapat dijangkau. Periksa koneksi kabel ke Router atau status interface Router.`
    )
  }

  // Router forwarding (mendukung 1 atau lebih router terhubung langsung)
  const visitedRouters = new Set<string>()
  let currentRouter = gatewayEndpoint.node
  let currentHops = [...gatewayEndpoint.hops]
  let ttl = 63

  while (true) {
    if (visitedRouters.has(currentRouter.id)) {
      return buildPingFailure(
        targetIp,
        "Time to live exceeded.",
        "Terjadi routing loop antar-router.",
        currentHops
      )
    }
    visitedRouters.add(currentRouter.id)

    const outIface = findBestMatchingRouterInterface(currentRouter, targetIp)
    if (!outIface) {
      return buildPingFailure(
        targetIp,
        "Destination net unreachable.",
        `Router ${currentRouter.data.label} tidak memiliki interface aktif untuk subnet tujuan ${targetIp}.`,
        currentHops
      )
    }

    if (outIface.ipAddress === targetIp) {
      return buildPingSuccess(targetIp, ttl, currentHops)
    }

    const l2FromRouter = discoverL2ReachableEndpoints(
      nodes,
      edges,
      currentRouter.id,
      outIface.id
    )

    if (!l2FromRouter.hasAnyUpLinkFromSource) {
      return buildPingFailure(
        targetIp,
        "Destination host unreachable.",
        `Interface ${outIface.name} pada Router ${currentRouter.data.label} tidak terhubung ke kabel yang aktif (UP).`,
        currentHops
      )
    }

    const targetEndpoint = l2FromRouter.endpoints.find((ep) => {
      const iface = getEndpointInterface(ep.node, ep.portId)
      return iface?.adminUp && iface.ipAddress === targetIp
    })

    if (targetEndpoint) {
      const targetIface = getEndpointInterface(
        targetEndpoint.node,
        targetEndpoint.portId
      )

      if (
        targetIface &&
        !isIpInSubnet(targetIface.ipAddress, targetIface.cidr, outIface.ipAddress)
      ) {
        return buildPingFailure(
          targetIp,
          "Request timed out.",
          `Subnet mask pada tujuan ${targetEndpoint.node.data.label} (/${targetIface.cidr}) tidak sesuai dengan subnet gateway router (${outIface.ipAddress}).`,
          [...currentHops, ...targetEndpoint.hops.slice(1)]
        )
      }

      if (targetEndpoint.node.data.deviceType === "PC") {
        const targetPc = targetEndpoint.node.data as PCNodeData
        const targetGw = validateIpv4(targetPc.defaultGateway)
        if (!targetGw.valid || targetGw.normalizedIp !== outIface.ipAddress) {
          return buildPingFailure(
            targetIp,
            "Request timed out.",
            `Paket sampai ke ${targetPc.label}, tetapi Default Gateway tujuan (${targetPc.defaultGateway || "kosong"}) tidak mengarah ke interface Router (${outIface.ipAddress}) untuk jalur balik.`,
            [...currentHops, ...targetEndpoint.hops.slice(1)]
          )
        }
      }

      return buildPingSuccess(targetIp, ttl, [
        ...currentHops,
        ...targetEndpoint.hops.slice(1),
      ])
    }

    // Jika tidak langsung ketemu host tujuan, cek apakah ada next-hop Router di segmen keluar
    const nextRouterEndpoint = l2FromRouter.endpoints.find(
      (ep) =>
        ep.node.data.deviceType === "ROUTER" && !visitedRouters.has(ep.node.id)
    )

    if (nextRouterEndpoint) {
      currentRouter = nextRouterEndpoint.node
      currentHops = [...currentHops, ...nextRouterEndpoint.hops.slice(1)]
      ttl = Math.max(1, ttl - 1)
      continue
    }

    const reason = l2FromRouter.blockedByVlan
      ? `Paket dari Router ${currentRouter.data.label} terhalang isolasi VLAN berbeda pada Switch.`
      : l2FromRouter.encounteredDownLink
        ? `Kabel atau port dari Router ${currentRouter.data.label} menuju segmen tujuan sedang DOWN.`
        : `Host ${targetIp} tidak ditemukan di jaringan yang terhubung ke ${outIface.name}.`

    return buildPingFailure(targetIp, "Request timed out.", reason, currentHops)
  }
}

/**
 * Mengeksekusi perintah CLI pada perangkat terpilih (help, clear, ipconfig, show, ping).
 */
export function executeCliCommand(
  nodes: TopologyNode[],
  edges: TopologyEdge[],
  deviceId: string,
  rawCommand: string
): CliExecutionResult {
  const trimmed = rawCommand.trim()
  if (!trimmed) {
    return { action: "append", output: "", isError: false }
  }

  const device = nodes.find((node) => node.id === deviceId)
  if (!device) {
    return {
      action: "append",
      output: "Error: Perangkat tidak ditemukan di topologi.",
      isError: true,
    }
  }

  const tokens = trimmed.split(/\s+/)
  const cmd = tokens[0].toLowerCase()
  const normalizedFull = tokens.map((token) => token.toLowerCase()).join(" ")

  if (cmd === "clear" || cmd === "cls") {
    return { action: "clear", output: "", isError: false }
  }

  if (cmd === "help" || cmd === "?") {
    if (device.data.deviceType === "PC") {
      return {
        action: "append",
        output: [
          `Perintah tersedia pada ${device.data.label} (PC):`,
          "  help              Menampilkan daftar perintah",
          "  clear             Membersihkan layar terminal",
          "  ipconfig          Menampilkan konfigurasi IP, Mask, Gateway & status link",
          "  ping <target-ip>  Menguji konektivitas ke IP tujuan",
        ].join("\n"),
        isError: false,
      }
    }

    if (device.data.deviceType === "ROUTER") {
      return {
        action: "append",
        output: [
          `Perintah tersedia pada ${device.data.label} (Router):`,
          "  help                     Menampilkan daftar perintah",
          "  clear                    Membersihkan layar terminal",
          "  show ip interface brief  Menampilkan daftar interface, IP, dan status",
          "  ping <target-ip>         Menguji konektivitas ke IP tujuan",
        ].join("\n"),
        isError: false,
      }
    }

    return {
      action: "append",
      output: [
        `Perintah tersedia pada ${device.data.label} (Switch):`,
        "  help             Menampilkan daftar perintah",
        "  clear            Membersihkan layar terminal",
        "  show vlan brief  Menampilkan konfigurasi VLAN dan status tiap port",
      ].join("\n"),
      isError: false,
    }
  }

  if (cmd === "ipconfig") {
    if (device.data.deviceType !== "PC") {
      return {
        action: "append",
        output: `Perintah 'ipconfig' hanya untuk PC. Gunakan '${device.data.deviceType === "ROUTER" ? "show ip interface brief" : "show vlan brief"}'.`,
        isError: true,
      }
    }

    const pcData = device.data as PCNodeData
    const iface = pcData.interfaces[0]
    const hasConnectedCable = edges.some((edge) => {
      const link = getEdgeConnectedPort(edge, device.id)
      return (
        link !== null &&
        (!link.localPortId || link.localPortId === iface.id) &&
        (edge.data?.status ?? "up") === "up"
      )
    })
    const linkState =
      iface.adminUp && hasConnectedCable ? "Connected" : "Media Disconnected"

    return {
      action: "append",
      output: [
        `Ethernet adapter ${iface.name}:`,
        `   Link Status . . . . . : ${linkState}`,
        `   IPv4 Address. . . . . : ${iface.ipAddress || "(not set)"}`,
        `   Subnet Mask . . . . . : ${cidrToSubnetMask(iface.cidr)} (/${iface.cidr})`,
        `   Default Gateway . . . : ${pcData.defaultGateway || "(not set)"}`,
      ].join("\n"),
      isError: false,
    }
  }

  if (
    normalizedFull === "show ip interface brief" ||
    normalizedFull === "sh ip int br"
  ) {
    if (device.data.deviceType === "SWITCH") {
      return {
        action: "append",
        output: "Switch L2 tidak memiliki routed IP interface. Gunakan 'show vlan brief'.",
        isError: true,
      }
    }

    const interfaces = device.data.interfaces
    const lines = [
      "Interface   IP-Address       Mask             Status",
      ...interfaces.map((iface) => {
        const ipText = (iface.ipAddress || "unassigned").padEnd(16)
        const maskText = `/${iface.cidr}`.padEnd(16)
        const statusText = iface.adminUp ? "up" : "administratively down"
        return `${iface.name.padEnd(12)}${ipText} ${maskText} ${statusText}`
      }),
    ]
    return {
      action: "append",
      output: lines.join("\n"),
      isError: false,
    }
  }

  if (normalizedFull === "show vlan brief" || normalizedFull === "sh vlan br") {
    if (device.data.deviceType !== "SWITCH") {
      return {
        action: "append",
        output: `Perintah 'show vlan brief' hanya tersedia pada Switch.`,
        isError: true,
      }
    }

    const switchData = device.data as SwitchNodeData
    const lines = [
      "Port     VLAN   Status",
      ...switchData.ports.map((port) => {
        const vlanText = String(port.vlanId).padEnd(6)
        const statusText = port.adminUp ? "up" : "down"
        return `${port.name.padEnd(9)}${vlanText} ${statusText}`
      }),
    ]
    return {
      action: "append",
      output: lines.join("\n"),
      isError: false,
    }
  }

  if (cmd === "ping") {
    const targetArg = tokens[1]
    if (!targetArg) {
      return {
        action: "append",
        output: "Penggunaan: ping <target-ip> (contoh: ping 192.168.1.20)",
        isError: true,
      }
    }

    const result = simulatePing(nodes, edges, deviceId, targetArg)
    return {
      action: "append",
      output: result.outputLines.join("\n"),
      isError: !result.success,
    }
  }

  return {
    action: "append",
    output: `Perintah tidak dikenali: '${trimmed}'. Ketik 'help' untuk melihat daftar perintah.`,
    isError: true,
  }
}
