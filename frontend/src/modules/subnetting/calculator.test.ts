import { describe, expect, it } from "vitest"
import {
  buildSubnetStepGuide,
  calculateSubnet,
  ipToLong,
  isValidCidr,
  isValidIpv4,
  longToIp,
  validateIpv4,
} from "./calculator"

describe("validateIpv4 & isValidIpv4", () => {
  it("menerima alamat IPv4 valid termasuk batas 0 dan 255", () => {
    expect(isValidIpv4("0.0.0.0")).toBe(true)
    expect(isValidIpv4("192.168.1.10")).toBe(true)
    expect(isValidIpv4("255.255.255.255")).toBe(true)
    expect(validateIpv4(" 10.0.0.1 ")).toEqual({
      valid: true,
      normalizedIp: "10.0.0.1",
      octets: [10, 0, 0, 1],
    })
  })

  it("menolak alamat IPv4 tidak valid", () => {
    const invalidInputs = [
      "",
      "   ",
      "999.168.1.1",
      "192.168.1",
      "192.168.1.1.1",
      "192.168.01.1",
      "192.168.-1.1",
      "192.168.1.a",
      "192.168. 1.1",
      "192.168.1.",
    ]

    for (const input of invalidInputs) {
      expect(isValidIpv4(input)).toBe(false)
      const res = validateIpv4(input)
      expect(res.valid).toBe(false)
    }
  })
})

describe("isValidCidr", () => {
  it("menerima bilangan bulat 0 hingga 32", () => {
    expect(isValidCidr(0)).toBe(true)
    expect(isValidCidr(24)).toBe(true)
    expect(isValidCidr(32)).toBe(true)
  })

  it("menolak nilai di luar 0–32 atau bukan bilangan bulat", () => {
    expect(isValidCidr(-1)).toBe(false)
    expect(isValidCidr(33)).toBe(false)
    expect(isValidCidr(24.5)).toBe(false)
    expect(isValidCidr(Number.NaN)).toBe(false)
  })
})

describe("ipToLong & longToIp", () => {
  it("melakukan konversi bolak-balik IPv4 dan unsigned 32-bit integer secara akurat", () => {
    expect(ipToLong("0.0.0.0")).toBe(0)
    expect(ipToLong("192.168.1.10")).toBe(3232235786)
    expect(ipToLong("255.255.255.255")).toBe(4294967295)

    expect(longToIp(0)).toBe("0.0.0.0")
    expect(longToIp(3232235786)).toBe("192.168.1.10")
    expect(longToIp(4294967295)).toBe("255.255.255.255")
  })

  it("melempar error pada input invalid", () => {
    expect(() => ipToLong("999.0.0.1")).toThrow()
    expect(() => longToIp(-1)).toThrow()
    expect(() => longToIp(4294967296)).toThrow()
    expect(() => longToIp(12.34)).toThrow()
  })
})

describe("calculateSubnet — CIDR umum", () => {
  it("menghitung /24 dengan benar (AC-1.1)", () => {
    const output = calculateSubnet("192.168.10.45", 24)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      ip: "192.168.10.45",
      cidr: 24,
      networkId: "192.168.10.0",
      broadcastAddress: "192.168.10.255",
      subnetMask: "255.255.255.0",
      wildcardMask: "0.0.0.255",
      firstUsableHost: "192.168.10.1",
      lastUsableHost: "192.168.10.254",
      totalAddresses: 256,
      totalUsableHosts: 254,
      hostMode: "standard",
      note: null,
    })
  })

  it("menghitung /26 dengan benar", () => {
    const output = calculateSubnet("192.168.1.130", 26)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "192.168.1.128",
      broadcastAddress: "192.168.1.191",
      subnetMask: "255.255.255.192",
      wildcardMask: "0.0.0.63",
      firstUsableHost: "192.168.1.129",
      lastUsableHost: "192.168.1.190",
      totalAddresses: 64,
      totalUsableHosts: 62,
      hostMode: "standard",
    })
  })

  it("menghitung /28 dengan benar", () => {
    const output = calculateSubnet("10.0.0.35", 28)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "10.0.0.32",
      broadcastAddress: "10.0.0.47",
      subnetMask: "255.255.255.240",
      wildcardMask: "0.0.0.15",
      firstUsableHost: "10.0.0.33",
      lastUsableHost: "10.0.0.46",
      totalAddresses: 16,
      totalUsableHosts: 14,
    })
  })

  it("menghitung /30 dengan benar", () => {
    const output = calculateSubnet("172.16.5.6", 30)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "172.16.5.4",
      broadcastAddress: "172.16.5.7",
      subnetMask: "255.255.255.252",
      wildcardMask: "0.0.0.3",
      firstUsableHost: "172.16.5.5",
      lastUsableHost: "172.16.5.6",
      totalAddresses: 4,
      totalUsableHosts: 2,
    })
  })

  it("menghitung prefix lintas oktet (/22) dengan benar", () => {
    const output = calculateSubnet("172.16.5.20", 22)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "172.16.4.0",
      broadcastAddress: "172.16.7.255",
      subnetMask: "255.255.252.0",
      wildcardMask: "0.0.3.255",
      firstUsableHost: "172.16.4.1",
      lastUsableHost: "172.16.7.254",
      totalAddresses: 1024,
      totalUsableHosts: 1022,
    })
  })
})

describe("calculateSubnet — Representasi Biner (AC-1.2)", () => {
  it("memecah 32-bit IP dan Subnet Mask menjadi 4 oktet biner dengan batas bit Network/Host yang tepat", () => {
    const output = calculateSubnet("192.168.1.10", 26)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data.ipBinary).toBe("11000000.10101000.00000001.00001010")
    expect(output.data.maskBinary).toBe("11111111.11111111.11111111.11000000")

    expect(output.data.ipOctets).toHaveLength(4)
    const allIpBits = output.data.ipOctets.flatMap((octet) => octet.bits)
    expect(allIpBits).toHaveLength(32)

    const networkBits = allIpBits.filter((bit) => bit.kind === "network")
    const hostBits = allIpBits.filter((bit) => bit.kind === "host")
    expect(networkBits).toHaveLength(26)
    expect(hostBits).toHaveLength(6)
    expect(output.data.ipOctets[3].bits[0].kind).toBe("network")
    expect(output.data.ipOctets[3].bits[1].kind).toBe("network")
    expect(output.data.ipOctets[3].bits[2].kind).toBe("host")
  })
})

describe("calculateSubnet — Edge Cases (/0, /31, /32)", () => {
  it("menangani /0 tanpa bug shift 32-bit JavaScript", () => {
    const output = calculateSubnet("10.20.30.40", 0)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "0.0.0.0",
      broadcastAddress: "255.255.255.255",
      subnetMask: "0.0.0.0",
      wildcardMask: "255.255.255.255",
      firstUsableHost: "0.0.0.1",
      lastUsableHost: "255.255.255.254",
      totalAddresses: 4294967296,
      totalUsableHosts: 4294967294,
      hostMode: "standard",
    })
    expect(output.data.maskBinary).toBe("00000000.00000000.00000000.00000000")
  })

  it("menangani /31 sebagai Point-to-Point Link RFC 3021", () => {
    const output = calculateSubnet("10.0.0.1", 31)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "10.0.0.0",
      broadcastAddress: "10.0.0.1",
      subnetMask: "255.255.255.254",
      wildcardMask: "0.0.0.1",
      firstUsableHost: "10.0.0.0",
      lastUsableHost: "10.0.0.1",
      totalAddresses: 2,
      totalUsableHosts: 2,
      hostMode: "point-to-point",
    })
    expect(output.data.note).toContain("RFC 3021")
  })

  it("menangani /32 sebagai Single Host Route dengan 0 usable host dan tanpa rentang host keliru", () => {
    const output = calculateSubnet("192.168.1.50", 32)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "192.168.1.50",
      broadcastAddress: "192.168.1.50",
      subnetMask: "255.255.255.255",
      wildcardMask: "0.0.0.0",
      firstUsableHost: null,
      lastUsableHost: null,
      totalAddresses: 1,
      totalUsableHosts: 0,
      hostMode: "host-route",
    })
    expect(Number.isNaN(output.data.totalUsableHosts)).toBe(false)
    expect(output.data.note).toContain("/32")
  })
})

describe("calculateSubnet — Input Invalid", () => {
  it("mengembalikan ok: false dan pesan error tanpa crash untuk IP atau CIDR tidak valid", () => {
    const invalidIp = calculateSubnet("999.168.1.1", 24)
    expect(invalidIp.ok).toBe(false)
    if (!invalidIp.ok) {
      expect(invalidIp.error.length).toBeGreaterThan(0)
    }

    const incompleteIp = calculateSubnet("192.168.1", 24)
    expect(incompleteIp.ok).toBe(false)

    const invalidCidrHigh = calculateSubnet("192.168.1.1", 33)
    expect(invalidCidrHigh.ok).toBe(false)

    const invalidCidrNegative = calculateSubnet("192.168.1.1", -1)
    expect(invalidCidrNegative.ok).toBe(false)
  })
})

describe("buildSubnetStepGuide — Panduan Langkah Hitung", () => {
  it("menghitung interesting octet, block size, dan blok untuk /26", () => {
    const calc = calculateSubnet("192.168.1.130", 26)
    expect(calc.ok).toBe(true)
    if (!calc.ok) return

    const guide = buildSubnetStepGuide(calc.data)
    expect(guide).toMatchObject({
      networkBits: 26,
      hostBits: 6,
      totalAddresses: 64,
      totalUsableHosts: 62,
      hostMode: "standard",
      interestingOctetIndex: 3,
      interestingOctetNumber: 4,
      maskInterestingOctet: 192,
      ipInterestingOctet: 130,
      blockSize: 64,
      allBlockMultiples: [0, 64, 128, 192],
      blockStart: 128,
      nextBlockStart: 192,
      blockEnd: 191,
    })
  })

  it("menangani prefix lintas oktet (/22) pada oktet ke-3", () => {
    const calc = calculateSubnet("172.16.5.20", 22)
    expect(calc.ok).toBe(true)
    if (!calc.ok) return

    const guide = buildSubnetStepGuide(calc.data)
    expect(guide).toMatchObject({
      networkBits: 22,
      hostBits: 10,
      interestingOctetIndex: 2,
      interestingOctetNumber: 3,
      maskInterestingOctet: 252,
      ipInterestingOctet: 5,
      blockSize: 4,
      blockStart: 4,
      nextBlockStart: 8,
      blockEnd: 7,
    })
    expect(guide.allBlockMultiples.slice(0, 4)).toEqual([0, 4, 8, 12])
  })

  it("menangani /24 sebagai blok penuh 256 pada oktet ke-4", () => {
    const calc = calculateSubnet("192.168.10.45", 24)
    expect(calc.ok).toBe(true)
    if (!calc.ok) return

    const guide = buildSubnetStepGuide(calc.data)
    expect(guide).toMatchObject({
      interestingOctetNumber: 4,
      maskInterestingOctet: 0,
      ipInterestingOctet: 45,
      blockSize: 256,
      allBlockMultiples: [0],
      blockStart: 0,
      nextBlockStart: 256,
      blockEnd: 255,
    })
  })

  it("menangani kasus khusus /0, /31, dan /32", () => {
    const calc0 = calculateSubnet("10.20.30.40", 0)
    expect(calc0.ok).toBe(true)
    if (calc0.ok) {
      const guide0 = buildSubnetStepGuide(calc0.data)
      expect(guide0).toMatchObject({
        networkBits: 0,
        hostBits: 32,
        interestingOctetNumber: 1,
        blockSize: 256,
        blockStart: 0,
        blockEnd: 255,
      })
    }

    const calc31 = calculateSubnet("10.0.0.1", 31)
    expect(calc31.ok).toBe(true)
    if (calc31.ok) {
      const guide31 = buildSubnetStepGuide(calc31.data)
      expect(guide31).toMatchObject({
        networkBits: 31,
        hostBits: 1,
        totalAddresses: 2,
        totalUsableHosts: 2,
        hostMode: "point-to-point",
        interestingOctetNumber: 4,
        maskInterestingOctet: 254,
        blockSize: 2,
        blockStart: 0,
        nextBlockStart: 2,
        blockEnd: 1,
      })
    }

    const calc32 = calculateSubnet("192.168.1.50", 32)
    expect(calc32.ok).toBe(true)
    if (calc32.ok) {
      const guide32 = buildSubnetStepGuide(calc32.data)
      expect(guide32).toMatchObject({
        networkBits: 32,
        hostBits: 0,
        totalAddresses: 1,
        totalUsableHosts: 0,
        hostMode: "host-route",
        interestingOctetNumber: 4,
        maskInterestingOctet: 255,
        blockSize: 1,
        blockStart: 50,
        nextBlockStart: 51,
        blockEnd: 50,
      })
    }
  })
})
