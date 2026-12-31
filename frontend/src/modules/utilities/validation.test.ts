import { describe, expect, it } from "vitest"
import {
  validateDomainName,
  validateHostOrIp,
  validatePingCount,
  validatePort,
} from "./validation"

describe("validation Modul 3", () => {
  it("validateHostOrIp menerima IPv4, IPv6, dan hostname valid serta menolak injeksi", () => {
    expect(validateHostOrIp("1.1.1.1")).toEqual({
      valid: true,
      value: "1.1.1.1",
    })
    expect(validateHostOrIp("2001:4860:4860::8888")).toEqual({
      valid: true,
      value: "2001:4860:4860::8888",
    })
    expect(validateHostOrIp("  Google.COM ")).toEqual({
      valid: true,
      value: "google.com",
    })

    expect(validateHostOrIp("").valid).toBe(false)
    expect(validateHostOrIp("999.168.1.1").valid).toBe(false)
    expect(validateHostOrIp("8.8.8.8; rm -rf /").valid).toBe(false)
    expect(validateHostOrIp("8.8.8.8 && dir").valid).toBe(false)
  })

  it("validateDomainName menerima domain tetapi menolak alamat IP mentah", () => {
    expect(validateDomainName("Example.COM")).toEqual({
      valid: true,
      value: "example.com",
    })
    expect(validateDomainName("1.1.1.1").valid).toBe(false)
  })

  it("validatePingCount hanya menerima bilangan bulat 1–5", () => {
    expect(validatePingCount(1)).toEqual({ valid: true, value: 1 })
    expect(validatePingCount(5)).toEqual({ valid: true, value: 5 })
    expect(validatePingCount(0).valid).toBe(false)
    expect(validatePingCount(6).valid).toBe(false)
    expect(validatePingCount(2.5).valid).toBe(false)
  })

  it("validatePort hanya menerima port TCP 1–65535", () => {
    expect(validatePort("443")).toEqual({ valid: true, value: 443 })
    expect(validatePort(1)).toEqual({ valid: true, value: 1 })
    expect(validatePort(65535)).toEqual({ valid: true, value: 65535 })

    expect(validatePort("").valid).toBe(false)
    expect(validatePort("0").valid).toBe(false)
    expect(validatePort("65536").valid).toBe(false)
    expect(validatePort("80.5").valid).toBe(false)
  })
})
