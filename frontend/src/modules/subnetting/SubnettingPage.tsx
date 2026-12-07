import { Binary, Calculator, CheckCircle2 } from "lucide-react"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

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
        <Badge variant="secondary">Placeholder · Target Phase 2</Badge>
      </div>

      <Tabs defaultValue="visualizer" className="space-y-4">
        <TabsList>
          <TabsTrigger value="visualizer" className="gap-1.5">
            <Binary className="size-4" />
            Visualizer
          </TabsTrigger>
          <TabsTrigger value="quiz" className="gap-1.5">
            <CheckCircle2 className="size-4" />
            Quiz Mode
          </TabsTrigger>
        </TabsList>

        <TabsContent value="visualizer">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Calculator className="size-4" />
                  Input IPv4 &amp; CIDR
                </CardTitle>
                <CardDescription>
                  Area input alamat IP dan prefix CIDR (misal /24, /28, /30).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Input
                    disabled
                    placeholder="Contoh: 192.168.1.10"
                    aria-label="Alamat IPv4"
                  />
                  <Input
                    disabled
                    className="w-24"
                    placeholder="/24"
                    aria-label="Prefix CIDR"
                  />
                </div>
                <Button disabled className="w-full" variant="secondary">
                  Akan diaktifkan di Phase 2
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Hasil &amp; Visualisasi Biner
                </CardTitle>
                <CardDescription>
                  Network ID, Broadcast, Subnet Mask, Usable Host, dan pemecahan
                  32-bit biner Network vs Host akan tampil di sini.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Menunggu implementasi pure functions di{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  src/modules/subnetting/calculator.ts
                </code>
                .
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="quiz">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Quiz Subnetting</CardTitle>
              <CardDescription>
                Latihan soal acak dengan level Easy, Medium, dan Hard beserta
                pembahasan langkah demi langkah (AC-1.4).
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Komponen QuizView akan dibangun pada Phase 2.
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </section>
  )
}
