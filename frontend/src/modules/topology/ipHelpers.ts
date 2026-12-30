import {
  calculateSubnet,
  cidrToMaskLong,
  isValidCidr,
  longToIp,
  validateIpv4,
} from "../subnetting/calculator"
import type { TopologyNode } from "./types"

export type OptionalIpv4Validation =
  | { valid: true; normalizedIp: string }
  | { valid: false; error: string }

/**
 * Memvalidasi input IPv4 yang boleh dikosongkan (misal Default Gateway atau interface non-aktif).
 */
export function validateOptionalIpv4(ip: string): OptionalIpv4Validation {
  const trimmed = ip.trim()
  if (trimmed.length === 0) {
    return { valid: true, normalizedIp: "" }
  }

  const result = validateIpv4(trimmed)
  if (!result.valid) {
    return { valid: false, error: result.error }
  }

  return { valid: true, normalizedIp: result.normalizedIp }
}

/**
 * Memvalidasi input IPv4 host pada subnet tertentu: menolak format tidak valid,
 * serta menolak Network ID dan Broadcast Address untuk prefix < /31.
 */
export function validateHostIpv4(
  ip: string,
  cidr: number
): OptionalIpv4Validation {
  const base = validateOptionalIpv4(ip)
  if (!base.valid || base.normalizedIp === "") {
    return base
  }

  if (isValidCidr(cidr) && cidr < 31) {
    const subnet = calculateSubnet(base.normalizedIp, cidr)
    if (subnet.ok) {
      if (base.normalizedIp === subnet.data.networkId) {
        return {
          valid: false,
          error: `${base.normalizedIp}/${cidr} adalah Network ID, bukan alamat host yang valid.`,
        }
      }
      if (base.normalizedIp === subnet.data.broadcastAddress) {
        return {
          valid: false,
          error: `${base.normalizedIp}/${cidr} adalah Broadcast Address, bukan alamat host yang valid.`,
        }
      }
    }
  }

  return base
}

/**
 * Mengonversi prefix CIDR (0–32) menjadi string subnet mask desimal.
 */
export function cidrToSubnetMask(cidr: number): string {
  if (!isValidCidr(cidr)) {
    return "255.255.255.0"
  }
  return longToIp(cidrToMaskLong(cidr))
}

/**
 * Mendeteksi IPv4 yang dipakai ganda oleh lebih dari satu interface aktif/terkonfigurasi.
 * Mengembalikan Map<ipAddress, daftarLabelInterface[]>.
 */
export function findIpConflicts(
  nodes: TopologyNode[]
): Map<string, string[]> {
  const ipOwners = new Map<string, string[]>()

  for (const node of nodes) {
    if (node.data.deviceType === "SWITCH") {
      continue
    }

    for (const iface of node.data.interfaces) {
      const validation = validateIpv4(iface.ipAddress)
      if (!validation.valid) {
        continue
      }

      const owners = ipOwners.get(validation.normalizedIp) ?? []
      owners.push(`${node.data.label} (${iface.name})`)
      ipOwners.set(validation.normalizedIp, owners)
    }
  }

  const conflicts = new Map<string, string[]>()
  for (const [ip, owners] of ipOwners.entries()) {
    if (owners.length > 1) {
      conflicts.set(ip, owners)
    }
  }

  return conflicts
}
