import { describe, expect, it } from "vitest"
import {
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
  it("menghasilkan CIDR yang sesuai untuk level Easy, Medium, dan Hard (AC-1.4)", () => {
    const difficulties: QuizDifficulty[] = ["easy", "medium", "hard"]
    const rng = createSeededRng(42)

    for (const difficulty of difficulties) {
      const allowed = DIFFICULTY_CIDR_MAP[difficulty]
      for (let i = 0; i < 15; i++) {
        const q = generateQuizQuestion(difficulty, rng)
        expect(q.difficulty).toBe(difficulty)
        expect(allowed).toContain(q.cidr)
        expect(q.ip).not.toBe(q.expected.networkId)
        expect(q.ip).not.toBe(q.expected.broadcastAddress)
      }
    }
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

  it("menilai per kolom saat sebagian jawaban salah dan tetap memberi pembahasan", () => {
    const rng = createSeededRng(123)
    const question = generateQuizQuestion("hard", rng)

    const evaluation = evaluateQuizAnswers(question, {
      networkId: question.expected.networkId,
      broadcastAddress: "0.0.0.0",
      firstUsableHost: question.expected.firstUsableHost,
      lastUsableHost: "255.255.255.255",
    })

    expect(evaluation.isAllCorrect).toBe(false)
    expect(evaluation.correctCount).toBe(2)
    expect(evaluation.fields.networkId.isCorrect).toBe(true)
    expect(evaluation.fields.broadcastAddress.isCorrect).toBe(false)
    expect(evaluation.fields.firstUsableHost.isCorrect).toBe(true)
    expect(evaluation.fields.lastUsableHost.isCorrect).toBe(false)
    expect(evaluation.explanation.join(" ")).toContain(`/${question.cidr}`)
  })
})
