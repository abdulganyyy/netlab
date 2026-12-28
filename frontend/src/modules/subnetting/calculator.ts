export type BitKind = "network" | "host"

export interface BinaryBit {
  value: "0" | "1"
  kind: BitKind
  globalIndex: number
}

export interface BinaryOctet {
  decimal: number
  binary: string
  bits: BinaryBit[]
}

export type SubnetHostMode = "standard" | "point-to-point" | "host-route"

export interface SubnetResult {
  ip: string
  cidr: number
  networkId: string
  broadcastAddress: string
  subnetMask: string
  wildcardMask: string
  firstUsableHost: string | null
  lastUsableHost: string | null
  totalAddresses: number
  totalUsableHosts: number
  hostMode: SubnetHostMode
  note: string | null
  ipBinary: string
  maskBinary: string
  ipOctets: BinaryOctet[]
  maskOctets: BinaryOctet[]
}

export interface SubnetStepGuide {
  networkBits: number
  hostBits: number
  totalAddresses: number
  totalUsableHosts: number
  hostMode: SubnetHostMode
  /** Indeks oktet menarik (0 = oktet ke-1 .. 3 = oktet ke-4) */
  interestingOctetIndex: number
  /** Nomor oktet menarik untuk tampilan (1..4) */
  interestingOctetNumber: number
  /** Nilai desimal subnet mask pada oktet menarik */
  maskInterestingOctet: number
  /** Nilai desimal IP input pada oktet menarik */
  ipInterestingOctet: number
  /** Block size = 256 - maskInterestingOctet */
  blockSize: number
  /** Daftar seluruh kelipatan block size pada rentang 0–255 */
  allBlockMultiples: number[]
  /** Batas awal blok (kelipatan blockSize terbesar <= ipInterestingOctet) */
  blockStart: number
  /** Awal blok berikutnya (blockStart + blockSize) */
  nextBlockStart: number
  /** Batas akhir blok (nextBlockStart - 1) */
  blockEnd: number
}

export type SubnetCalculationOutput =
  | { ok: true; data: SubnetResult }
  | { ok: false; error: string }

export type Ipv4ValidationResult =
  | { valid: true; normalizedIp: string; octets: [number, number, number, number] }
  | { valid: false; error: string }

const OCTET_PATTERN = /^(0|[1-9]\d{0,2})$/

/**
 * Memvalidasi string alamat IPv4 (4 oktet desimal 0–255 tanpa leading zero).
 */
export function validateIpv4(ip: string): Ipv4ValidationResult {
  const trimmed = ip.trim()
  if (trimmed.length === 0) {
    return { valid: false, error: "Alamat IP tidak boleh kosong." }
  }

  const parts = trimmed.split(".")
  if (parts.length !== 4) {
    return {
      valid: false,
      error: "Format IPv4 harus terdiri dari 4 oktet yang dipisahkan titik.",
    }
  }

  const octets: number[] = []
  for (const part of parts) {
    if (!OCTET_PATTERN.test(part)) {
      return {
        valid: false,
        error: `Oktet "${part}" tidak valid. Gunakan angka 0–255 tanpa awalan nol berlebih.`,
      }
    }
    const num = Number(part)
    if (num < 0 || num > 255) {
      return {
        valid: false,
        error: `Nilai oktet ${num} di luar rentang 0–255.`,
      }
    }
    octets.push(num)
  }

  return {
    valid: true,
    normalizedIp: trimmed,
    octets: [octets[0], octets[1], octets[2], octets[3]],
  }
}

/**
 * Mengecek apakah string adalah alamat IPv4 valid.
 */
export function isValidIpv4(ip: string): boolean {
  return validateIpv4(ip).valid
}

/**
 * Mengecek apakah prefix CIDR berupa bilangan bulat dalam rentang 0–32.
 */
export function isValidCidr(cidr: number): boolean {
  return Number.isInteger(cidr) && cidr >= 0 && cidr <= 32
}

/**
 * Mengonversi alamat IPv4 string ke unsigned 32-bit integer.
 */
export function ipToLong(ip: string): number {
  const validation = validateIpv4(ip)
  if (!validation.valid) {
    throw new Error(validation.error)
  }

  const [a, b, c, d] = validation.octets
  return (((a << 24) | (b << 16) | (c << 8) | d) >>> 0)
}

/**
 * Mengonversi unsigned 32-bit integer ke string alamat IPv4.
 */
export function longToIp(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new Error(
      `Nilai integer ${value} di luar rentang unsigned 32-bit (0–4294967295).`
    )
  }

  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ].join(".")
}

/**
 * Menghitung subnet mask 32-bit unsigned integer dari prefix CIDR (0–32).
 */
export function cidrToMaskLong(cidr: number): number {
  if (!isValidCidr(cidr)) {
    throw new Error(`Prefix CIDR /${cidr} tidak valid. Gunakan nilai 0–32.`)
  }
  if (cidr === 0) {
    return 0
  }
  return (0xffffffff << (32 - cidr)) >>> 0
}

function buildBinaryOctets(value: number, cidr: number): BinaryOctet[] {
  const octets: BinaryOctet[] = []

  for (let octetIndex = 0; octetIndex < 4; octetIndex++) {
    const shift = (3 - octetIndex) * 8
    const decimal = (value >>> shift) & 0xff
    const binary = decimal.toString(2).padStart(8, "0")
    const bits: BinaryBit[] = []

    for (let bitOffset = 0; bitOffset < 8; bitOffset++) {
      const globalIndex = octetIndex * 8 + bitOffset
      bits.push({
        value: binary[bitOffset] === "1" ? "1" : "0",
        kind: globalIndex < cidr ? "network" : "host",
        globalIndex,
      })
    }

    octets.push({ decimal, binary, bits })
  }

  return octets
}

/**
 * Menghitung informasi subnet IPv4 lengkap beserta representasi biner per oktet.
 * Mengembalikan objek terstruktur tanpa melempar error pada input invalid.
 */
export function calculateSubnet(
  ip: string,
  cidr: number
): SubnetCalculationOutput {
  const ipValidation = validateIpv4(ip)
  if (!ipValidation.valid) {
    return { ok: false, error: ipValidation.error }
  }

  if (!isValidCidr(cidr)) {
    return {
      ok: false,
      error: "Prefix CIDR harus berupa bilangan bulat antara 0 dan 32.",
    }
  }

  const ipLong = ipToLong(ipValidation.normalizedIp)
  const maskLong = cidrToMaskLong(cidr)
  const wildcardLong = (~maskLong) >>> 0
  const networkLong = (ipLong & maskLong) >>> 0
  const broadcastLong = (networkLong | wildcardLong) >>> 0
  const totalAddresses = 2 ** (32 - cidr)

  let firstUsableHost: string | null
  let lastUsableHost: string | null
  let totalUsableHosts: number
  let hostMode: SubnetHostMode
  let note: string | null = null

  if (cidr === 32) {
    hostMode = "host-route"
    totalUsableHosts = 0
    firstUsableHost = null
    lastUsableHost = null
    note =
      "Single Host Route (/32): merepresentasikan tepat 1 alamat host (0 usable host dalam rentang subnet)."
  } else if (cidr === 31) {
    hostMode = "point-to-point"
    totalUsableHosts = 2
    firstUsableHost = longToIp(networkLong)
    lastUsableHost = longToIp(broadcastLong)
    note =
      "Point-to-Point Link (/31 - RFC 3021): kedua alamat dapat digunakan langsung untuk link antar-router tanpa alamat broadcast terpisah."
  } else {
    hostMode = "standard"
    totalUsableHosts = totalAddresses - 2
    firstUsableHost = longToIp((networkLong + 1) >>> 0)
    lastUsableHost = longToIp((broadcastLong - 1) >>> 0)
  }

  const ipOctets = buildBinaryOctets(ipLong, cidr)
  const maskOctets = buildBinaryOctets(maskLong, cidr)

  return {
    ok: true,
    data: {
      ip: ipValidation.normalizedIp,
      cidr,
      networkId: longToIp(networkLong),
      broadcastAddress: longToIp(broadcastLong),
      subnetMask: longToIp(maskLong),
      wildcardMask: longToIp(wildcardLong),
      firstUsableHost,
      lastUsableHost,
      totalAddresses,
      totalUsableHosts,
      hostMode,
      note,
      ipBinary: ipOctets.map((octet) => octet.binary).join("."),
      maskBinary: maskOctets.map((octet) => octet.binary).join("."),
      ipOctets,
      maskOctets,
    },
  }
}

/**
 * Menghasilkan data langkah hitung subnetting manual (Step-by-Step Guide)
 * berdasarkan hasil kalkulasi subnet saat ini.
 */
export function buildSubnetStepGuide(result: SubnetResult): SubnetStepGuide {
  const networkBits = result.cidr
  const hostBits = 32 - result.cidr
  const interestingOctetIndex = Math.min(3, Math.floor(result.cidr / 8))
  const interestingOctetNumber = interestingOctetIndex + 1

  const maskInterestingOctet = result.maskOctets[interestingOctetIndex].decimal
  const ipInterestingOctet = result.ipOctets[interestingOctetIndex].decimal
  const blockSize = 256 - maskInterestingOctet

  if (blockSize <= 0) {
    throw new Error(`Block size tidak valid (${blockSize}) untuk subnet mask.`)
  }

  const allBlockMultiples: number[] = []
  for (let value = 0; value < 256; value += blockSize) {
    allBlockMultiples.push(value)
  }

  const blockStart = Math.floor(ipInterestingOctet / blockSize) * blockSize
  const nextBlockStart = blockStart + blockSize
  const blockEnd = nextBlockStart - 1

  return {
    networkBits,
    hostBits,
    totalAddresses: result.totalAddresses,
    totalUsableHosts: result.totalUsableHosts,
    hostMode: result.hostMode,
    interestingOctetIndex,
    interestingOctetNumber,
    maskInterestingOctet,
    ipInterestingOctet,
    blockSize,
    allBlockMultiples,
    blockStart,
    nextBlockStart,
    blockEnd,
  }
}
