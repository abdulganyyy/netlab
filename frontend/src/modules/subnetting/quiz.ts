import { calculateSubnet, ipToLong, longToIp, type SubnetResult } from "./calculator"

export type QuizDifficulty = "easy" | "medium" | "hard"

export type QuizFieldKey =
  | "networkId"
  | "broadcastAddress"
  | "firstUsableHost"
  | "lastUsableHost"

export type QuizAnswers = Record<QuizFieldKey, string>

export interface QuizQuestion {
  id: string
  difficulty: QuizDifficulty
  ip: string
  cidr: number
  expected: QuizAnswers
  solution: SubnetResult
}

export interface QuizFieldEvaluation {
  field: QuizFieldKey
  label: string
  userAnswer: string
  expectedAnswer: string
  isCorrect: boolean
}

export interface QuizEvaluationResult {
  isAllCorrect: boolean
  correctCount: number
  totalFields: number
  fields: Record<QuizFieldKey, QuizFieldEvaluation>
  explanation: string[]
}

export const DIFFICULTY_CIDR_MAP: Record<QuizDifficulty, readonly number[]> = {
  easy: [8, 16, 24],
  medium: [25, 26, 27, 28, 29, 30],
  hard: [17, 18, 19, 20, 21, 22, 23],
}

const FIELD_LABELS: Record<QuizFieldKey, string> = {
  networkId: "Network ID",
  broadcastAddress: "Broadcast Address",
  firstUsableHost: "First Usable Host",
  lastUsableHost: "Last Usable Host",
}

function randomInt(min: number, max: number, rng: () => number): number {
  const value = Math.floor(rng() * (max - min + 1)) + min
  return Math.min(max, Math.max(min, value))
}

function generateBaseIp(difficulty: QuizDifficulty, rng: () => number): string {
  if (difficulty === "easy") {
    const classChoice = randomInt(0, 2, rng)
    if (classChoice === 0) {
      return `10.${randomInt(1, 254, rng)}.${randomInt(1, 254, rng)}.${randomInt(1, 254, rng)}`
    }
    if (classChoice === 1) {
      return `172.${randomInt(16, 31, rng)}.${randomInt(1, 254, rng)}.${randomInt(1, 254, rng)}`
    }
    return `192.168.${randomInt(1, 254, rng)}.${randomInt(1, 254, rng)}`
  }

  if (difficulty === "medium") {
    return `192.168.${randomInt(1, 254, rng)}.${randomInt(1, 254, rng)}`
  }

  // Hard (/17-/23): gunakan rentang 172.16-31.x.y atau 10.x.y.z
  if (rng() < 0.5) {
    return `172.${randomInt(16, 31, rng)}.${randomInt(1, 254, rng)}.${randomInt(1, 254, rng)}`
  }
  return `10.${randomInt(0, 255, rng)}.${randomInt(1, 254, rng)}.${randomInt(1, 254, rng)}`
}

/**
 * Menghasilkan soal subnetting acak berdasarkan tingkat kesulitan (AC-1.4).
 */
export function generateQuizQuestion(
  difficulty: QuizDifficulty,
  rng: () => number = Math.random
): QuizQuestion {
  const allowedCidrs = DIFFICULTY_CIDR_MAP[difficulty]
  const cidr = allowedCidrs[randomInt(0, allowedCidrs.length - 1, rng)]

  let candidateIp = generateBaseIp(difficulty, rng)
  let calc = calculateSubnet(candidateIp, cidr)

  if (!calc.ok) {
    throw new Error(`Gagal menghitung soal quiz: ${calc.error}`)
  }

  // Hindari IP yang kebetulan tepat sama dengan Network ID atau Broadcast Address
  if (
    candidateIp === calc.data.networkId ||
    candidateIp === calc.data.broadcastAddress
  ) {
    const netLong = ipToLong(calc.data.networkId)
    const total = calc.data.totalAddresses
    const offset = total > 2 ? randomInt(1, total - 2, rng) : 1
    candidateIp = longToIp((netLong + offset) >>> 0)
    calc = calculateSubnet(candidateIp, cidr)
    if (!calc.ok) {
      throw new Error(`Gagal menghitung ulang soal quiz: ${calc.error}`)
    }
  }

  const solution = calc.data
  if (!solution.firstUsableHost || !solution.lastUsableHost) {
    throw new Error("Soal quiz membutuhkan rentang usable host standar.")
  }

  return {
    id: `${difficulty}-${candidateIp}-${cidr}-${Math.floor(rng() * 1_000_000)}`,
    difficulty,
    ip: candidateIp,
    cidr,
    expected: {
      networkId: solution.networkId,
      broadcastAddress: solution.broadcastAddress,
      firstUsableHost: solution.firstUsableHost,
      lastUsableHost: solution.lastUsableHost,
    },
    solution,
  }
}

/**
 * Membangun langkah penjelasan perhitungan subnetting untuk soal tertentu.
 */
export function buildSubnetExplanation(solution: SubnetResult): string[] {
  const {
    cidr,
    ip,
    subnetMask,
    networkId,
    broadcastAddress,
    firstUsableHost,
    lastUsableHost,
    totalUsableHosts,
    hostMode,
    maskOctets,
  } = solution
  const hostBits = 32 - cidr
  const steps: string[] = [
    `Prefix /${cidr} berarti ${cidr} bit awal adalah bit Network dan ${hostBits} bit sisanya adalah bit Host, sehingga Subnet Mask = ${subnetMask}.`,
  ]

  if (cidr === 0) {
    steps.push(
      "Karena /0 memiliki 0 bit Network, seluruh 32 bit (4 oktet penuh 0 sampai 255) merupakan bagian Host."
    )
  } else if (cidr === 32) {
    steps.push(
      "Karena /32 mengunci seluruh 32 bit di semua oktet, tidak ada bit Host yang tersisa."
    )
  } else if (cidr % 8 === 0) {
    const fixedOctets = cidr / 8
    steps.push(
      `Karena /${cidr} tepat di batas oktet ke-${fixedOctets}, seluruh oktet setelahnya menjadi bagian Host (0 sampai 255).`
    )
  } else {
    const octetIdx = Math.floor(cidr / 8)
    const interestingOctetNumber = octetIdx + 1
    const maskDecimal = maskOctets[octetIdx].decimal
    const blockSize = 256 - maskDecimal
    steps.push(
      `Oktet penentu berada di oktet ke-${interestingOctetNumber} dengan nilai mask ${maskDecimal}, sehingga ukuran blok (block size) = 256 - ${maskDecimal} = ${blockSize}.`
    )
  }

  steps.push(
    `Network ID diperoleh dari operasi bitwise ${ip} AND ${subnetMask} = ${networkId}.`
  )

  if (hostMode === "host-route") {
    steps.push(
      `Pada /32 (Single Host Route), tidak ada Broadcast Address terpisah; alamat tunggalnya adalah ${networkId}.`
    )
    steps.push(
      "Usable Host berjumlah 0 karena seluruh 32 bit hanya merepresentasikan 1 host spesifik."
    )
  } else if (hostMode === "point-to-point") {
    steps.push(
      `Pada /31 (RFC 3021 Point-to-Point), tidak ada Broadcast Address terpisah; alamat akhir bloknya adalah ${broadcastAddress}.`
    )
    steps.push(
      `Kedua alamat (${firstUsableHost} dan ${lastUsableHost}) langsung digunakan sebagai host point-to-point (total ${totalUsableHosts} host).`
    )
  } else {
    steps.push(
      `Broadcast Address adalah alamat terakhir dalam blok subnet ini, yaitu ${broadcastAddress}.`
    )
    steps.push(
      `Usable Host berada di antara Network ID + 1 dan Broadcast - 1: ${firstUsableHost} sampai ${lastUsableHost} (total ${totalUsableHosts.toLocaleString("id-ID")} host).`
    )
  }

  return steps
}

/**
 * Mengevaluasi jawaban pengguna per kolom dan menyediakan pembahasan lengkap.
 */
export function evaluateQuizAnswers(
  question: QuizQuestion,
  answers: QuizAnswers
): QuizEvaluationResult {
  const keys: QuizFieldKey[] = [
    "networkId",
    "broadcastAddress",
    "firstUsableHost",
    "lastUsableHost",
  ]

  let correctCount = 0
  const fields = {} as Record<QuizFieldKey, QuizFieldEvaluation>

  for (const key of keys) {
    const userAnswer = answers[key].trim()
    const expectedAnswer = question.expected[key]
    const isCorrect = userAnswer === expectedAnswer
    if (isCorrect) {
      correctCount += 1
    }
    fields[key] = {
      field: key,
      label: FIELD_LABELS[key],
      userAnswer,
      expectedAnswer,
      isCorrect,
    }
  }

  return {
    isAllCorrect: correctCount === keys.length,
    correctCount,
    totalFields: keys.length,
    fields,
    explanation: buildSubnetExplanation(question.solution),
  }
}
