import { AlertCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"

export interface UtilityErrorInfo {
  message: string
  detail?: string | null
  code?: string | null
}

interface UtilityErrorAlertProps {
  error: UtilityErrorInfo
}

export function UtilityErrorAlert({ error }: UtilityErrorAlertProps) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/40 bg-destructive/5 p-3.5 text-sm"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-destructive">{error.message}</p>
            {error.code && (
              <Badge
                variant="outline"
                className="border-destructive/40 font-mono text-[11px] text-destructive"
              >
                {error.code}
              </Badge>
            )}
          </div>
          {error.detail && (
            <p className="text-xs text-muted-foreground">{error.detail}</p>
          )}
        </div>
      </div>
    </div>
  )
}
