import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import { CornerDownLeft, Eraser, Terminal } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useTopologyStore } from "../store"
import type { TopologyNode } from "../types"

function getQuickCommands(node: TopologyNode, allNodes: TopologyNode[]): string[] {
  const otherPc = allNodes.find(
    (candidate) =>
      candidate.id !== node.id &&
      candidate.data.deviceType === "PC" &&
      candidate.data.interfaces[0]?.ipAddress
  )
  const sampleTarget =
    otherPc?.data.deviceType === "PC"
      ? otherPc.data.interfaces[0]?.ipAddress
      : "192.168.1.20"

  if (node.data.deviceType === "PC") {
    return ["help", "ipconfig", `ping ${sampleTarget}`]
  }
  if (node.data.deviceType === "ROUTER") {
    return ["help", "show ip interface brief", `ping ${sampleTarget}`]
  }
  return ["help", "show vlan brief"]
}

export function CliTerminal() {
  const nodes = useTopologyStore((state) => state.nodes)
  const selectedElement = useTopologyStore((state) => state.selectedElement)
  const selectElement = useTopologyStore((state) => state.selectElement)
  const runCliCommand = useTopologyStore((state) => state.runCliCommand)
  const clearCliHistory = useTopologyStore((state) => state.clearCliHistory)

  const [commandInput, setCommandInput] = useState("")
  const [historyCursor, setHistoryCursor] = useState<number | null>(null)
  const outputRef = useRef<HTMLDivElement>(null)

  const selectedNode =
    selectedElement?.kind === "node"
      ? nodes.find((node) => node.id === selectedElement.id)
      : undefined

  const cliHistory = selectedNode?.data.cliHistory ?? []

  useEffect(() => {
    const container = outputRef.current
    if (container) {
      container.scrollTop = container.scrollHeight
    }
  }, [cliHistory.length, selectedNode?.id])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedNode || !commandInput.trim()) {
      return
    }
    runCliCommand(selectedNode.id, commandInput)
    setCommandInput("")
    setHistoryCursor(null)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!selectedNode || cliHistory.length === 0) {
      return
    }

    if (event.key === "ArrowUp") {
      event.preventDefault()
      const nextIndex =
        historyCursor === null
          ? cliHistory.length - 1
          : Math.max(0, historyCursor - 1)
      setHistoryCursor(nextIndex)
      setCommandInput(cliHistory[nextIndex].command)
      return
    }

    if (event.key === "ArrowDown") {
      event.preventDefault()
      if (historyCursor === null) {
        return
      }
      if (historyCursor >= cliHistory.length - 1) {
        setHistoryCursor(null)
        setCommandInput("")
      } else {
        const nextIndex = historyCursor + 1
        setHistoryCursor(nextIndex)
        setCommandInput(cliHistory[nextIndex].command)
      }
    }
  }

  const quickCommands = selectedNode ? getQuickCommands(selectedNode, nodes) : []

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Terminal className="size-4" />
            CLI Simulator
          </span>
          {selectedNode && (
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="font-mono text-[11px]">
                {selectedNode.data.label}
              </Badge>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                title="Clear terminal"
                onClick={() => clearCliHistory(selectedNode.id)}
              >
                <Eraser className="size-3.5" />
              </Button>
            </div>
          )}
        </CardTitle>
        <CardDescription>
          Jalankan perintah diagnostik langsung dari perangkat aktif.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {selectedNode ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {quickCommands.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => runCliCommand(selectedNode.id, cmd)}
                  className="rounded border bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:bg-muted"
                >
                  {cmd}
                </button>
              ))}
            </div>

            <div className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 text-zinc-100">
              <div
                ref={outputRef}
                className="h-60 space-y-2.5 overflow-y-auto p-3 font-mono text-xs"
              >
                {cliHistory.length === 0 ? (
                  <div className="text-zinc-500">
                    Siap di {selectedNode.data.label}. Ketik{" "}
                    <span className="text-zinc-300">help</span> atau klik chip
                    perintah di atas.
                  </div>
                ) : (
                  cliHistory.map((entry) => (
                    <div key={entry.id} className="space-y-1">
                      <div className="text-sky-400">
                        <span className="text-zinc-500">
                          {selectedNode.data.label}&gt;{" "}
                        </span>
                        {entry.command}
                      </div>
                      {entry.output && (
                        <pre
                          className={cn(
                            "whitespace-pre-wrap break-words font-mono leading-relaxed",
                            entry.isError ? "text-rose-400" : "text-emerald-300"
                          )}
                        >
                          {entry.output}
                        </pre>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-2 border-t border-zinc-800 bg-zinc-900/70 px-3 py-2"
              >
                <label htmlFor="cli-command-input" className="sr-only">
                  Perintah CLI untuk {selectedNode.data.label}
                </label>
                <span className="shrink-0 font-mono text-xs text-zinc-400">
                  {selectedNode.data.label}&gt;
                </span>
                <input
                  id="cli-command-input"
                  name="cliCommand"
                  type="text"
                  value={commandInput}
                  onChange={(e) => {
                    setCommandInput(e.target.value)
                    setHistoryCursor(null)
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Ketik perintah (mis. ping 192.168.1.20)"
                  className="min-w-0 flex-1 bg-transparent font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                />
                <Button
                  type="submit"
                  size="icon-xs"
                  variant="secondary"
                  disabled={!commandInput.trim()}
                  title="Jalankan perintah"
                >
                  <CornerDownLeft className="size-3" />
                </Button>
              </form>
            </div>
          </>
        ) : (
          <div className="space-y-2.5 rounded-md border border-dashed bg-muted/30 p-3 text-xs text-muted-foreground">
            <p>
              Pilih salah satu perangkat di kanvas untuk membuka terminal CLI-nya:
            </p>
            {nodes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {nodes.map((node) => (
                  <Button
                    key={node.id}
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => selectElement({ kind: "node", id: node.id })}
                  >
                    {node.data.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
