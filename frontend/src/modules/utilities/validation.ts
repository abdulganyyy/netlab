/**
 * Validasi input client-side untuk Modul 3 (selaras dengan validasi Pydantic backend).
 */

export const PING_MIN_COUNT = 1
export const PING_MAX_COUNT = 5
export const PING_DEFAULT_COUNT = 4

export const PORT_MIN = 1
export const PORT_MAX = 65535

const HOSTNAME_LABEL_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/

export function isValidIpv4(value: string): boolean {
  const parts = value.split(".")
  if (parts.length !== 4) return false

  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false
    const num = Number(part)
    return num >= 0 && num <= 255 && String(num) === part
  })
}

export function isValidIpv6(value: string): boolean {
  if (!value.includes(":")) return false
  try {
    const parsed = new URL(`http://[${value}]`)
    return parsed.hostname.startsWith("[") && parsed.hostname.endsWith("]")
  } catch {
    return false
  }
}

export function isIpAddress(value: string): boolean {
  return isValidIpv4(value) || isValidIpv6(value)
}

export type ValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; error: string }

/**
 * Validasi host berupa alamat IPv4/IPv6 atau hostname RFC 1123.
 */
export function validateHostOrIp(rawValue: string): ValidationResult<string> {
  const value = rawValue.trim()
  if (!value) {
    return { valid: false, error: "Host atau alamat IP tidak boleh kosong." }
  }
  if (value.length > 253) {
    return { valid: false, error: "Panjang host maksimal 253 karakter." }
  }
  if (value.startsWith("-")) {
    return { valid: false, error: "Host tidak boleh diawali karakter '-'." }
  }

  if (isIpAddress(value)) {
    return { valid: true, value }
  }

  if (value.startsWith(".") || value.endsWith(".")) {
    return { valid: false, error: "Format hostname tidak valid." }
  }

  const labels = value.split(".")
  if (labels.some((label) => !HOSTNAME_LABEL_RE.test(label))) {
    return {
      valid: false,
      error:
        "Format host tidak valid. Gunakan huruf, angka, titik, atau '-' tanpa spasi/simbol khusus.",
    }
  }

  if (/^\d+$/.test(labels[labels.length - 1])) {
    return { valid: false, error: "Alamat IP atau hostname tidak valid." }
  }

  return { valid: true, value: value.toLowerCase() }
}

/**
 * Validasi nama domain untuk DNS Lookup (menolak IP mentah).
 */
export function validateDomainName(rawValue: string): ValidationResult<string> {
  const hostResult = validateHostOrIp(rawValue)
  if (!hostResult.valid) {
    return hostResult
  }

  if (isIpAddress(hostResult.value)) {
    return {
      valid: false,
      error: "Masukkan nama domain (misal example.com), bukan alamat IP.",
    }
  }

  return hostResult
}

/**
 * Validasi jumlah paket ping (1–5).
 */
export function validatePingCount(rawCount: number): ValidationResult<number> {
  if (!Number.isInteger(rawCount)) {
    return { valid: false, error: "Jumlah paket harus berupa bilangan bulat." }
  }
  if (rawCount < PING_MIN_COUNT || rawCount > PING_MAX_COUNT) {
    return {
      valid: false,
      error: `Jumlah paket ping harus antara ${PING_MIN_COUNT} hingga ${PING_MAX_COUNT}.`,
    }
  }
  return { valid: true, value: rawCount }
}

/**
 * Validasi nomor port TCP (1–65535).
 */
export function validatePort(rawPort: string | number): ValidationResult<number> {
  const parsed =
    typeof rawPort === "number" ? rawPort : Number(rawPort.trim())

  if (!Number.isInteger(parsed) || String(rawPort).trim() === "") {
    return { valid: false, error: "Port harus berupa angka bulat." }
  }
  if (parsed < PORT_MIN || parsed > PORT_MAX) {
    return {
      valid: false,
      error: `Port harus berada di rentang ${PORT_MIN}–${PORT_MAX}.`,
    }
  }
  return { valid: true, value: parsed }
}
