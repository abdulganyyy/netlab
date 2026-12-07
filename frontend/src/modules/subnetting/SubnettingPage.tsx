import { Binary, CheckCircle2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BinaryView } from "./BinaryView"
import { QuizView } from "./QuizView"

export function SubnettingPage() {
  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Modul 1: Subnetting Visualizer &amp; Quiz
            </h1>
            <Badge variant="outline">Frontend Only</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Pelajari pemecahan bit biner IPv4, CIDR, dan latih kecepatan hitung
            subnetting secara interaktif.
          </p>
        </div>
      </div>

      <Tabs defaultValue="visualizer" className="space-y-4">
        <TabsList>
          <TabsTrigger value="visualizer" className="gap-1.5">
            <Binary className="size-4" />
            Visualizer
          </TabsTrigger>
          <TabsTrigger value="quiz" className="gap-1.5">
            <CheckCircle2 className="size-4" />
            Quiz
          </TabsTrigger>
        </TabsList>

        <TabsContent value="visualizer">
          <BinaryView />
        </TabsContent>

        <TabsContent value="quiz">
          <QuizView />
        </TabsContent>
      </Tabs>
    </section>
  )
}
