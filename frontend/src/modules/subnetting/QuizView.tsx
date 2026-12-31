import { useState, type FormEvent } from "react"
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Trophy,
  XCircle,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { validateIpv4 } from "./calculator"
import {
  evaluateQuizAnswers,
  generateQuizQuestion,
  type QuizAnswers,
  type QuizDifficulty,
  type QuizEvaluationResult,
  type QuizFieldKey,
  type QuizQuestion,
} from "./quiz"

const EMPTY_ANSWERS: QuizAnswers = {
  networkId: "",
  broadcastAddress: "",
  firstUsableHost: "",
  lastUsableHost: "",
}

const DIFFICULTY_OPTIONS: Array<{
  id: QuizDifficulty
  label: string
  hint: string
}> = [
  { id: "easy", label: "Easy", hint: "/8, /16, /24" },
  { id: "medium", label: "Medium", hint: "/25–/30" },
  { id: "hard", label: "Hard", hint: "/17–/23" },
]

const FIELD_INPUTS: Array<{
  key: QuizFieldKey
  label: string
  placeholder: string
}> = [
  {
    key: "networkId",
    label: "Network ID",
    placeholder: "Contoh: 192.168.1.0",
  },
  {
    key: "broadcastAddress",
    label: "Broadcast Address",
    placeholder: "Contoh: 192.168.1.255",
  },
  {
    key: "firstUsableHost",
    label: "First Usable Host",
    placeholder: "Contoh: 192.168.1.1",
  },
  {
    key: "lastUsableHost",
    label: "Last Usable Host",
    placeholder: "Contoh: 192.168.1.254",
  },
]

export function QuizView() {
  const [difficulty, setDifficulty] = useState<QuizDifficulty>("easy")
  const [question, setQuestion] = useState<QuizQuestion>(() =>
    generateQuizQuestion("easy")
  )
  const [answers, setAnswers] = useState<QuizAnswers>(EMPTY_ANSWERS)
  const [evaluation, setEvaluation] = useState<QuizEvaluationResult | null>(
    null
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [score, setScore] = useState({ correct: 0, total: 0 })

  function startNewQuestion(nextDifficulty: QuizDifficulty = difficulty) {
    setQuestion(generateQuizQuestion(nextDifficulty))
    setAnswers(EMPTY_ANSWERS)
    setEvaluation(null)
    setFormError(null)
  }

  function handleDifficultyChange(nextDifficulty: QuizDifficulty) {
    setDifficulty(nextDifficulty)
    startNewQuestion(nextDifficulty)
  }

  function handleAnswerChange(field: QuizFieldKey, value: string) {
    setAnswers((prev) => ({ ...prev, [field]: value }))
    if (formError) {
      setFormError(null)
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (evaluation) return

    for (const { key, label } of FIELD_INPUTS) {
      const validation = validateIpv4(answers[key])
      if (!validation.valid) {
        setFormError(`Kolom ${label}: ${validation.error}`)
        return
      }
    }

    setFormError(null)
    const result = evaluateQuizAnswers(question, answers)
    setEvaluation(result)
    setScore((prev) => ({
      correct: prev.correct + (result.isAllCorrect ? 1 : 0),
      total: prev.total + 1,
    }))
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <HelpCircle className="size-4" />
                Pengaturan &amp; Skor Quiz
              </CardTitle>
              <CardDescription>
                Pilih tingkat kesulitan lalu hitung Network ID, Broadcast, dan
                rentang host dari alamat IP yang diberikan.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-xs">
                <Trophy className="size-3.5 text-amber-500" />
                Skor: {score.correct} / {score.total} soal
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => startNewQuestion()}
                className="gap-1.5"
              >
                <RefreshCw className="size-3.5" />
                Soal Baru
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Tingkat Kesulitan:
          </span>
          {DIFFICULTY_OPTIONS.map((option) => (
            <Button
              key={option.id}
              type="button"
              size="sm"
              variant={difficulty === option.id ? "default" : "outline"}
              onClick={() => handleDifficultyChange(option.id)}
              className="gap-1.5"
            >
              <span>{option.label}</span>
              <span className="text-[11px] opacity-75">({option.hint})</span>
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardDescription>Hitung parameter subnet untuk:</CardDescription>
              <CardTitle className="mt-1 font-mono text-2xl tracking-tight">
                {question.ip}/{question.cidr}
              </CardTitle>
            </div>
            <Badge variant="outline" className="uppercase">
              {question.difficulty}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {FIELD_INPUTS.map(({ key, label, placeholder }) => {
                const fieldEval = evaluation?.fields[key]
                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor={`quiz-${key}`}
                        className="text-sm font-medium"
                      >
                        {label}
                      </label>
                      {fieldEval && (
                        <Badge
                          variant={
                            fieldEval.isCorrect ? "secondary" : "destructive"
                          }
                          className={
                            fieldEval.isCorrect
                              ? "gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "gap-1"
                          }
                        >
                          {fieldEval.isCorrect ? (
                            <>
                              <CheckCircle2 className="size-3" />
                              Benar
                            </>
                          ) : (
                            <>
                              <XCircle className="size-3" />
                              Salah
                            </>
                          )}
                        </Badge>
                      )}
                    </div>
                    <Input
                      id={`quiz-${key}`}
                      name={key}
                      value={answers[key]}
                      onChange={(e) => handleAnswerChange(key, e.target.value)}
                      placeholder={placeholder}
                      disabled={Boolean(evaluation)}
                      aria-invalid={fieldEval ? !fieldEval.isCorrect : false}
                      aria-describedby={
                        fieldEval && !fieldEval.isCorrect
                          ? `quiz-${key}-feedback`
                          : undefined
                      }
                      className="font-mono"
                    />
                    {fieldEval && !fieldEval.isCorrect && (
                      <p
                        id={`quiz-${key}-feedback`}
                        className="text-xs text-muted-foreground"
                      >
                        Jawaban benar:{" "}
                        <span className="font-mono font-semibold text-foreground">
                          {fieldEval.expectedAnswer}
                        </span>
                      </p>
                    )}
                  </div>
                )
              })}
            </div>

            {formError && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-xs text-destructive"
              >
                <AlertCircle className="size-3.5 shrink-0" />
                {formError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!evaluation ? (
                <Button type="submit">Periksa Jawaban</Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => startNewQuestion()}
                  className="gap-1.5"
                >
                  <RefreshCw className="size-4" />
                  Lanjut Soal Berikutnya
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {evaluation && (
        <Card
          aria-live="polite"
          className={
            evaluation.isAllCorrect
              ? "border-emerald-500/40 bg-emerald-500/5"
              : "border-amber-500/40 bg-amber-500/5"
          }
        >
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              {evaluation.isAllCorrect ? (
                <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <XCircle className="size-4 text-amber-600 dark:text-amber-400" />
              )}
              Hasil: {evaluation.correctCount} dari {evaluation.totalFields}{" "}
              kolom benar
            </CardTitle>
            <CardDescription>
              Pembahasan langkah demi langkah untuk {question.ip}/
              {question.cidr}:
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              {evaluation.explanation.map((step, index) => (
                <li key={`${question.id}-step-${index}`}>{step}</li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
