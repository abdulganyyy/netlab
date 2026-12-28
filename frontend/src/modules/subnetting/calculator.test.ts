import { describe, expect, it } from "vitest"
import {
  buildSubnetStepGuide,
  calculateSubnet,
  cidrToMaskLong,
  ipToLong,
  isValidCidr,
  isValidIpv4,
  longToIp,
  validateIpv4,
} from "./calculator"

describe("validateIpv4 & isValidIpv4", () => {
  it("menerima alamat IPv4 valid termasuk batas ekstrem dan spasi tepi", () => {
    const validIps = [
      "0.0.0.0",
      "127.0.0.1",
      "128.0.0.0",
      "192.168.1.10",
      "255.255.255.255",
    ]
    for (const ip of validIps) {
      expect(isValidIpv4(ip)).toBe(true)
    }

    expect(validateIpv4(" 10.0.0.1 ")).toEqual({
      valid: true,
      normalizedIp: "10.0.0.1",
      octets: [10, 0, 0, 1],
    })
  })

  it("menolak seluruh skenario input IPv4 tidak valid tanpa crash", () => {
    const invalidInputs = [
      "",
      "   ",
      "\t\n",
      "999.168.1.1",
      "256.0.0.0",
      "192.168.1",
      "192.168.1.1.1",
      "010.0.0.1",
      "192.168.01.1",
      "00.0.0.0",
      "192.168.-1.1",
      "192.168.+1.1",
      "192.168.1.a",
      "192.168. 1.1",
      "192.168.1.",
      ".168.1.1",
      "192..1.1",
      "0x7f.0.0.1",
      "192.168.1.1/24",
    ]

    for (const input of invalidInputs) {
      expect(isValidIpv4(input)).toBe(false)
      const res = validateIpv4(input)
      expect(res.valid).toBe(false)
      if (!res.valid) {
        expect(res.error.length).toBeGreaterThan(0)
      }
    }
  })
})

describe("isValidCidr & cidrToMaskLong", () => {
  it("menerima bilangan bulat 0 hingga 32 dan menolak nilai invalid", () => {
    for (let cidr = 0; cidr <= 32; cidr++) {
      expect(isValidCidr(cidr)).toBe(true)
    }

    for (const invalid of [-1, 33, 24.5, Number.NaN, Infinity, -Infinity]) {
      expect(isValidCidr(invalid)).toBe(false)
    }
  })

  it("menghasilkan mask unsigned 32-bit akurat untuk /0, /1, /8, /16, /24, /30, /31, /32", () => {
    expect(longToIp(cidrToMaskLong(0))).toBe("0.0.0.0")
    expect(longToIp(cidrToMaskLong(1))).toBe("128.0.0.0")
    expect(longToIp(cidrToMaskLong(8))).toBe("255.0.0.0")
    expect(longToIp(cidrToMaskLong(16))).toBe("255.255.0.0")
    expect(longToIp(cidrToMaskLong(24))).toBe("255.255.255.0")
    expect(longToIp(cidrToMaskLong(30))).toBe("255.255.255.252")
    expect(longToIp(cidrToMaskLong(31))).toBe("255.255.255.254")
    expect(longToIp(cidrToMaskLong(32))).toBe("255.255.255.255")

    expect(() => cidrToMaskLong(-1)).toThrow()
    expect(() => cidrToMaskLong(33)).toThrow()
  })
})

describe("ipToLong & longToIp — Signed 32-bit Overflow Safety", () => {
  it("melakukan konversi bolak-balik IPv4 dan unsigned 32-bit integer secara akurat termasuk batas MSB 128.0.0.0", () => {
    const cases: Array<[string, number]> = [
      ["0.0.0.0", 0],
      ["127.0.0.1", 2130706433],
      ["128.0.0.0", 2147483648],
      ["192.168.1.10", 3232235786],
      ["255.255.255.255", 4294967295],
    ]

    for (const [ip, expectedLong] of cases) {
      expect(ipToLong(ip)).toBe(expectedLong)
      expect(longToIp(expectedLong)).toBe(ip)
    }
  })

  it("melempar error pada input invalid atau di luar rentang uint32", () => {
    expect(() => ipToLong("999.0.0.1")).toThrow()
    expect(() => longToIp(-1)).toThrow()
    expect(() => longToIp(4294967296)).toThrow()
    expect(() => longToIp(12.34)).toThrow()
    expect(() => longToIp(Number.NaN)).toThrow()
    expect(() => longToIp(Infinity)).toThrow()
  })
})

describe("calculateSubnet — Skenario Normal (Kelas A, B, C & CIDR Umum)", () => {
  it("menghitung Kelas A (/8) dengan benar", () => {
    const output = calculateSubnet("10.20.30.40", 8)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "10.0.0.0",
      broadcastAddress: "10.255.255.255",
      subnetMask: "255.0.0.0",
      wildcardMask: "0.255.255.255",
      firstUsableHost: "10.0.0.1",
      lastUsableHost: "10.255.255.254",
      totalAddresses: 16777216,
      totalUsableHosts: 16777214,
      hostMode: "standard",
      note: null,
    })
  })

  it("menghitung Kelas B (/16) dengan benar", () => {
    const output = calculateSubnet("172.16.45.100", 16)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "172.16.0.0",
      broadcastAddress: "172.16.255.255",
      subnetMask: "255.255.0.0",
      wildcardMask: "0.0.255.255",
      firstUsableHost: "172.16.0.1",
      lastUsableHost: "172.16.255.254",
      totalAddresses: 65536,
      totalUsableHosts: 65534,
      hostMode: "standard",
    })
  })

  it("menghitung Kelas C (/24) dengan benar (AC-1.1)", () => {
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

  it("menjamin invarian biner 32-bit dan zero NaN di seluruh prefix /0 sampai /32", () => {
    for (let cidr = 0; cidr <= 32; cidr++) {
      const output = calculateSubnet("192.168.178.99", cidr)
      expect(output.ok).toBe(true)
      if (!output.ok) continue

      const allIpBits = output.data.ipOctets.flatMap((o) => o.bits)
      const allMaskBits = output.data.maskOctets.flatMap((o) => o.bits)
      expect(allIpBits).toHaveLength(32)
      expect(allMaskBits).toHaveLength(32)
      expect(allIpBits.filter((b) => b.kind === "network")).toHaveLength(cidr)
      expect(allIpBits.filter((b) => b.kind === "host")).toHaveLength(32 - cidr)
      expect(Number.isNaN(output.data.totalAddresses)).toBe(false)
      expect(Number.isNaN(output.data.totalUsableHosts)).toBe(false)
    }
  })
})

describe("calculateSubnet — Edge Cases (/0, /1, /31, /32) & Batas IP Ekstrem", () => {
  it("menangani /0 pada 0.0.0.0 dan 10.20.30.40 tanpa bug shift 32-bit JavaScript", () => {
    for (const ip of ["0.0.0.0", "10.20.30.40", "255.255.255.255"]) {
      const output = calculateSubnet(ip, 0)
      expect(output.ok).toBe(true)
      if (!output.ok) continue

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
        maskBinary: "00000000.00000000.00000000.00000000",
      })
    }
  })

  it("menangani /1 dengan IP batas MSB 128.0.0.0", () => {
    const output = calculateSubnet("128.0.0.0", 1)
    expect(output.ok).toBe(true)
    if (!output.ok) return

    expect(output.data).toMatchObject({
      networkId: "128.0.0.0",
      broadcastAddress: "255.255.255.255",
      subnetMask: "128.0.0.0",
      wildcardMask: "127.255.255.255",
      firstUsableHost: "128.0.0.1",
      lastUsableHost: "255.255.255.254",
      totalAddresses: 2147483648,
      totalUsableHosts: 2147483646,
    })
  })

  it("menangani loopback 127.0.0.1/8 dan 0.0.0.0/24 secara akurat", () => {
    const loopback = calculateSubnet("127.0.0.1", 8)
    expect(loopback.ok).toBe(true)
    if (loopback.ok) {
      expect(loopback.data).toMatchObject({
        networkId: "127.0.0.0",
        broadcastAddress: "127.255.255.255",
        firstUsableHost: "127.0.0.1",
        lastUsableHost: "127.255.255.254",
      })
    }

    const zeroNet = calculateSubnet("0.0.0.0", 24)
    expect(zeroNet.ok).toBe(true)
    if (zeroNet.ok) {
      expect(zeroNet.data).toMatchObject({
        networkId: "0.0.0.0",
        broadcastAddress: "0.0.0.255",
        firstUsableHost: "0.0.0.1",
        lastUsableHost: "0.0.0.254",
      })
    }
  })

  it("menangani /31 sebagai Point-to-Point Link RFC 3021 termasuk pada batas 255.255.255.254", () => {
    const output = calculateSubnet("10.0.0.1", 31)
    expect(output.ok).toBe(true)
    if (output.ok) {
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
    }

    const high31 = calculateSubnet("255.255.255.254", 31)
    expect(high31.ok).toBe(true)
    if (high31.ok) {
      expect(high31.data).toMatchObject({
        networkId: "255.255.255.254",
        broadcastAddress: "255.255.255.255",
        firstUsableHost: "255.255.255.254",
        lastUsableHost: "255.255.255.255",
        totalAddresses: 2,
        totalUsableHosts: 2,
        hostMode: "point-to-point",
      })
    }
  })

  it("menangani /32 sebagai Single Host Route termasuk pada 255.255.255.255", () => {
    for (const ip of ["192.168.1.50", "255.255.255.255"]) {
      const output = calculateSubnet(ip, 32)
      expect(output.ok).toBe(true)
      if (!output.ok) continue

      expect(output.data).toMatchObject({
        networkId: ip,
        broadcastAddress: ip,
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
    }

    const high24 = calculateSubnet("255.255.255.255", 24)
    expect(high24.ok).toBe(true)
    if (high24.ok) {
      expect(high24.data).toMatchObject({
        networkId: "255.255.255.0",
        broadcastAddress: "255.255.255.255",
        firstUsableHost: "255.255.255.1",
        lastUsableHost: "255.255.255.254",
        totalUsableHosts: 254,
      })
    }
  })
})

describe("calculateSubnet — Input Invalid", () => {
  it("mengembalikan ok: false dan pesan error tanpa crash untuk IP atau CIDR tidak valid", () => {
    const invalidCases: Array<[string, number]> = [
      ["", 24],
      ["010.0.0.1", 24],
      ["999.168.1.1", 24],
      ["192.168.1", 24],
      ["192.168.1.1.1", 24],
      ["192.168.1.a", 24],
      ["192.168.1.1/24", 24],
      ["192.168.1.1", 33],
      ["192.168.1.1", -1],
      ["192.168.1.1", 24.5],
      ["192.168.1.1", Number.NaN],
    ]

    for (const [ip, cidr] of invalidCases) {
      const output = calculateSubnet(ip, cidr)
      expect(output.ok).toBe(false)
      if (!output.ok) {
        expect(output.error.length).toBeGreaterThan(0)
      }
    }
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
