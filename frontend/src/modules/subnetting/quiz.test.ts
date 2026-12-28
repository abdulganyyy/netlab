import { describe, expect, it } from "vitest"
import { calculateSubnet } from "./calculator"
import {
  buildSubnetExplanation,
  DIFFICULTY_CIDR_MAP,
  evaluateQuizAnswers,
  generateQuizQuestion,
  type QuizDifficulty,
} from "./quiz"

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

describe("generateQuizQuestion", () => {
  it("menghasilkan CIDR sesuai level Easy, Medium, dan Hard serta menghindari Network/Broadcast (AC-1.4)", () => {
    const difficulties: QuizDifficulty[] = ["easy", "medium", "hard"]
    const rng = createSeededRng(42)

    for (const difficulty of difficulties) {
      const allowed = DIFFICULTY_CIDR_MAP[difficulty]
      for (let i = 0; i < 30; i++) {
        const q = generateQuizQuestion(difficulty, rng)
        expect(q.difficulty).toBe(difficulty)
        expect(allowed).toContain(q.cidr)
        expect(q.ip).not.toBe(q.expected.networkId)
        expect(q.ip).not.toBe(q.expected.broadcastAddress)
      }
    }
  })

  it("tetap aman dan tidak menghasilkan nilai oktet invalid jika rng ekstrem (0 atau ~1)", () => {
    const zeroRng = () => 0
    const qZero = generateQuizQuestion("hard", zeroRng)
    expect(qZero.ip).not.toBe(qZero.expected.networkId)
    expect(qZero.ip).not.toBe(qZero.expected.broadcastAddress)

    const nearOneRng = () => 0.999999999
    const qOne = generateQuizQuestion("medium", nearOneRng)
    expect(qOne.ip).not.toBe(qOne.expected.networkId)
    expect(qOne.ip).not.toBe(qOne.expected.broadcastAddress)
  })
})

describe("evaluateQuizAnswers", () => {
  it("menilai benar semua jika seluruh kolom cocok (termasuk toleransi spasi di awal/akhir)", () => {
    const rng = createSeededRng(99)
    const question = generateQuizQuestion("medium", rng)

    const evaluation = evaluateQuizAnswers(question, {
      networkId: ` ${question.expected.networkId} `,
      broadcastAddress: question.expected.broadcastAddress,
      firstUsableHost: question.expected.firstUsableHost,
      lastUsableHost: question.expected.lastUsableHost,
    })

    expect(evaluation.isAllCorrect).toBe(true)
    expect(evaluation.correctCount).toBe(4)
    expect(evaluation.explanation.length).toBeGreaterThanOrEqual(4)
  })

  it("menilai salah untuk input kosong, leading zero, atau nilai keliru per kolom", () => {
    const rng = createSeededRng(123)
    const question = generateQuizQuestion("hard", rng)

    const evaluation = evaluateQuizAnswers(question, {
      networkId: "",
      broadcastAddress: `0${question.expected.broadcastAddress}`,
      firstUsableHost: question.expected.firstUsableHost,
      lastUsableHost: "255.255.255.255",
    })

    expect(evaluation.isAllCorrect).toBe(false)
    expect(evaluation.correctCount).toBe(1)
    expect(evaluation.fields.networkId.isCorrect).toBe(false)
    expect(evaluation.fields.broadcastAddress.isCorrect).toBe(false)
    expect(evaluation.fields.firstUsableHost.isCorrect).toBe(true)
    expect(evaluation.fields.lastUsableHost.isCorrect).toBe(false)
    expect(evaluation.explanation.join(" ")).toContain(`/${question.cidr}`)
  })
})

describe("buildSubnetExplanation", () => {
  it("menyertakan subnet mask, block size atau batas oktet, network, broadcast, dan host range", () => {
    const c24 = calculateSubnet("192.168.10.45", 24)
    expect(c24.ok).toBe(true)
    if (c24.ok) {
      const text = buildSubnetExplanation(c24.data).join(" ")
      expect(text).toContain("/24")
      expect(text).toContain("255.255.255.0")
      expect(text).toContain("192.168.10.0")
      expect(text).toContain("192.168.10.255")
    }

    const c26 = calculateSubnet("192.168.1.130", 26)
    expect(c26.ok).toBe(true)
    if (c26.ok) {
      const text = buildSubnetExplanation(c26.data).join(" ")
      expect(text).toContain("block size")
      expect(text).toContain("= 64")
    }
  })

  it("menghasilkan penjelasan akurat untuk edge case /0, /31, dan /32 tanpa teks null", () => {
    const c0 = calculateSubnet("10.0.0.1", 0)
    expect(c0.ok).toBe(true)
    if (c0.ok) {
      const text = buildSubnetExplanation(c0.data).join(" ")
      expect(text).toContain("0 bit Network")
      expect(text).not.toContain("oktet ke-0")
    }

    const c31 = calculateSubnet("10.0.0.1", 31)
    expect(c31.ok).toBe(true)
    if (c31.ok) {
      const text = buildSubnetExplanation(c31.data).join(" ")
      expect(text).toContain("RFC 3021")
      expect(text).not.toContain("Network ID + 1")
    }

    const c32 = calculateSubnet("192.168.1.50", 32)
    expect(c32.ok).toBe(true)
    if (c32.ok) {
      const text = buildSubnetExplanation(c32.data).join(" ")
      expect(text).toContain("Single Host Route")
      expect(text).not.toContain("null")
    }
  })
})
