import { type FormEvent, useEffect, useRef, useState } from "react"
import { Globe, Loader2 } from "lucide-react"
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
import { ApiClientError, runDnsLookup } from "../api"
import type { DnsLookupResponse, DnsRecordType } from "../types"
import { validateDomainName } from "../validation"
import { UtilityErrorAlert, type UtilityErrorInfo } from "./UtilityErrorAlert"

interface DnsPanelProps {
  isBackendReady: boolean
  apiBaseUrl: string
  onBackendOffline: (message: string) => void
}

const DNS_RECORD_TYPES: readonly DnsRecordType[] = [
  "A",
  "AAAA",
  "MX",
  "TXT",
  "NS",
]

export function DnsPanel({
  isBackendReady,
  apiBaseUrl,
  onBackendOffline,
}: DnsPanelProps) {
  const [domain, setDomain] = useState("")
  const [recordType, setRecordType] = useState<DnsRecordType>("A")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<UtilityErrorInfo | null>(null)
  const [result, setResult] = useState<DnsLookupResponse | null>(null)

  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const domainCheck = validateDomainName(domain)
    if (!domainCheck.valid) {
      setError({ message: domainCheck.error, code: "VALIDATION_ERROR" })
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setIsLoading(true)
    setError(null)

    try {
      const response = await runDnsLookup(
        { domain: domainCheck.value, record_type: recordType },
        { baseUrl: apiBaseUrl, signal: controller.signal },
      )
      if (!controller.signal.aborted) {
        setResult(response)
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === "REQUEST_ABORTED") return
        if (err.isOffline) {
          onBackendOffline(err.message)
        }
        setError({
          code: err.code,
          message: err.message,
          detail: err.detail,
        })
      } else {
        setError({
          code: "UNKNOWN_ERROR",
          message: "Terjadi kesalahan saat melakukan DNS lookup.",
        })
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Globe className="size-4 text-primary" />
          DNS Record Lookup
        </CardTitle>
        <CardDescription>
          Resolusi nama domain ke alamat IPv4 (A), IPv6 (AAAA), atau record
          MX/TXT/NS beserta waktu respons query.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <label
              htmlFor="dns-domain"
              className="text-xs font-medium text-muted-foreground"
            >
              Nama Domain
            </label>
            <Input
              id="dns-domain"
              name="domain"
              value={domain}
              onChange={(event) => setDomain(event.target.value)}
              placeholder="Contoh: example.com atau cloudflare.com"
              disabled={!isBackendReady || isLoading}
              aria-invalid={Boolean(error)}
            />
          </div>

          <div className="w-full space-y-1.5 sm:w-36">
            <label
              htmlFor="dns-record-type"
              className="text-xs font-medium text-muted-foreground"
            >
              Tipe Record
            </label>
            <select
              id="dns-record-type"
              name="recordType"
              value={recordType}
              onChange={(event) =>
                setRecordType(event.target.value as DnsRecordType)
              }
              disabled={!isBackendReady || isLoading}
              className="h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
            >
              {DNS_RECORD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <Button
            type="submit"
            disabled={!isBackendReady || isLoading}
            className="gap-1.5 sm:min-w-32"
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Mencari...
              </>
            ) : (
              "Lookup"
            )}
          </Button>
        </form>

        {!isBackendReady && (
          <p className="text-xs text-muted-foreground">
            Nyalakan server backend FastAPI terlebih dahulu untuk menjalankan
            DNS Lookup.
          </p>
        )}

        {error && <UtilityErrorAlert error={error} />}

        {result && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-muted-foreground">
                  Domain:
                </span>
                <span className="font-mono font-semibold">{result.domain}</span>
                <Badge variant="secondary">{result.record_type}</Badge>
              </div>
              <div className="flex items-center gap-3 text-muted-foreground">
                <span>
                  Ditemukan:{" "}
                  <strong className="text-foreground">
                    {result.records.length}
                  </strong>{" "}
                  record
                </span>
                <span>
                  Query time:{" "}
                  <strong className="font-mono text-foreground">
                    {result.query_time_ms} ms
                  </strong>
                </span>
              </div>
            </div>

            {result.records.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Domain <span className="font-mono">{result.domain}</span> valid,
                tetapi tidak memiliki record bertipe{" "}
                <span className="font-semibold">{result.record_type}</span>.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="w-12 px-3.5 py-2.5 font-medium">#</th>
                      <th className="w-24 px-3.5 py-2.5 font-medium">Type</th>
                      <th className="px-3.5 py-2.5 font-medium">Value</th>
                      <th className="w-24 px-3.5 py-2.5 text-right font-medium">
                        TTL
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {result.records.map((item, index) => (
                      <tr
                        key={`${item.value}-${index}`}
                        className="hover:bg-muted/20"
                      >
                        <td className="px-3.5 py-2.5 font-mono text-xs text-muted-foreground">
                          {index + 1}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <Badge variant="outline" className="font-mono">
                            {result.record_type}
                          </Badge>
                        </td>
                        <td className="break-all px-3.5 py-2.5 font-mono text-xs sm:text-sm">
                          {item.value}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs text-muted-foreground">
                          {item.ttl !== null ? `${item.ttl}s` : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
