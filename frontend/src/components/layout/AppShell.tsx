import type { ReactNode } from "react"
import { Activity, Calculator, Network, Share2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type ModuleId = "subnetting" | "topology" | "utilities"

interface AppShellProps {
  activeModule: ModuleId
  onModuleChange: (module: ModuleId) => void
  children: ReactNode
}

const MODULE_ITEMS: Array<{
  id: ModuleId
  label: string
  shortDesc: string
  icon: typeof Calculator
}> = [
  {
    id: "subnetting",
    label: "1. Subnetting",
    shortDesc: "Visualizer & Quiz",
    icon: Calculator,
  },
  {
    id: "topology",
    label: "2. Topology & CLI",
    shortDesc: "Simulator",
    icon: Share2,
  },
  {
    id: "utilities",
    label: "3. Network Utilities",
    shortDesc: "Real Diagnostics",
    icon: Activity,
  },
]

export function AppShell({
  activeModule,
  onModuleChange,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                <Network className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold tracking-tight">
                    NetLab
                  </span>
                  <Badge variant="secondary" className="text-[11px]">
                    v0.1 · Phase 1
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Hands-On Computer Networking Lab
                </p>
              </div>
            </div>
          </div>

          <Tabs
            value={activeModule}
            onValueChange={(value) => onModuleChange(value as ModuleId)}
            className="w-full sm:w-auto"
          >
            <TabsList className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto">
              {MODULE_ITEMS.map((item) => {
                const Icon = item.icon
                return (
                  <TabsTrigger
                    key={item.id}
                    value={item.id}
                    className="gap-1.5 px-3"
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </Tabs>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {children}
      </main>

      <footer className="border-t py-4 text-center text-xs text-muted-foreground">
        NetLab · Modular Architecture (Frontend Isolated Modules + FastAPI Utilities)
      </footer>
    </div>
  )
}
