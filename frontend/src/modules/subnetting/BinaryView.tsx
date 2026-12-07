import { useMemo, useState } from "react"
import { AlertCircle, Binary, Info, Network } from "lucide-react"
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
import { calculateSubnet, cidrToMaskLong, longToIp, type BinaryOctet } from "./calculator"

const QUICK_CIDRS = [24, 26, 28, 30, 31, 32] as const
const ALL_CIDRS = Array.from({ length: 33 }, (_, i) => i)

function BitRow({
  label,
  octets,
}: {
  label: string
  octets: BinaryOctet[]
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono">
          {octets.map((octet) => octet.decimal).join(".")}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {octets.map((octet, octetIdx) => (
          <div
            key={`${label}-octet-${octetIdx}`}
            className="rounded-lg border bg-muted/20 p-2"
          >
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Oktet {octetIdx + 1}</span>
              <span className="font-mono font-semibold text-foreground">
                {octet.decimal}
              </span>
            </div>
            <div className="grid grid-cols-8 gap-1">
              {octet.bits.map((bit) => (
                <span
                  key={bit.globalIndex}
                  title={`Bit ${bit.globalIndex + 1} (${bit.kind === "network" ? "Network" : "Host"})`}
                  className={
                    bit.kind === "network"
                      ? "flex h-7 items-center justify-center rounded border border-blue-500/30 bg-blue-500/15 font-mono text-xs font-semibold text-blue-700 dark:text-blue-300"
                      : "flex h-7 items-center justify-center rounded border border-emerald-500/30 bg-emerald-500/15 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                  }
                >
                  {bit.value}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function BinaryView() {
  const [ipInput, setIpInput] = useState("192.168.10.45")
  const [cidr, setCidr] = useState(24)

  const calculation = useMemo(
    () => calculateSubnet(ipInput, cidr),
    [ipInput, cidr]
  )

  const summaryRows = useMemo(() => {
    if (!calculation.ok) return []
    const { data } = calculation
    const usableRange =
      data.firstUsableHost && data.lastUsableHost
        ? `${data.firstUsableHost} – ${data.lastUsableHost}`
        : "Tidak ada (Single Host Route)"

    return [
      { label: "Network ID", value: `${data.networkId}/${data.cidr}` },
      { label: "Broadcast Address", value: data.broadcastAddress },
      { label: "Subnet Mask", value: data.subnetMask },
      { label: "Wildcard Mask", value: data.wildcardMask },
      { label: "Rentang Usable Host", value: usableRange },
      {
        label: "Total Usable Hosts",
        value: `${data.totalUsableHosts.toLocaleString("id-ID")} (dari ${data.totalAddresses.toLocaleString("id-ID")} alamat)`,
      },
    ]
  }, [calculation])

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Network className="size-4" />
            Input Alamat IPv4 &amp; Prefix CIDR
          </CardTitle>
          <CardDescription>
            Ubah IP atau geser prefix CIDR untuk melihat perubahan bit biner dan
            batas subnet secara real-time.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="ipv4-input"
                className="text-sm font-medium leading-none"
              >
                Alamat IPv4
              </label>
              <Input
                id="ipv4-input"
                value={ipInput}
                onChange={(e) => setIpInput(e.target.value)}
                placeholder="Contoh: 192.168.10.45"
                aria-invalid={!calculation.ok}
                className="font-mono"
              />
              {!calculation.ok && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs text-destructive"
                >
                  <AlertCircle className="size-3.5 shrink-0" />
                  {calculation.error}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="cidr-select"
                  className="text-sm font-medium leading-none"
                >
                  Prefix CIDR
                </label>
                <Badge variant="secondary" className="font-mono">
                  /{cidr} · {longToIp(cidrToMaskLong(cidr))}
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <input
                  id="cidr-slider"
                  type="range"
                  min={0}
                  max={32}
                  step={1}
                  value={cidr}
                  onChange={(e) => setCidr(Number(e.target.value))}
                  aria-label="Slider Prefix CIDR"
                  className="h-2 w-full cursor-pointer accent-primary"
                />
                <select
                  id="cidr-select"
                  value={cidr}
                  onChange={(e) => setCidr(Number(e.target.value))}
                  aria-label="Pilih Prefix CIDR"
                  className="h-9 rounded-md border border-input bg-background px-2.5 font-mono text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {ALL_CIDRS.map((prefix) => (
                    <option key={prefix} value={prefix}>
                      /{prefix}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Preset cepat:
            </span>
            {QUICK_CIDRS.map((preset) => (
              <Button
                key={preset}
                type="button"
                size="xs"
                variant={cidr === preset ? "default" : "outline"}
                onClick={() => setCidr(preset)}
                className="font-mono"
              >
                /{preset}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {calculation.ok ? (
        <>
          {calculation.data.note && (
            <Card className="border-blue-500/40 bg-blue-500/5">
              <CardContent className="flex items-start gap-2.5 pt-4 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <p>{calculation.data.note}</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Binary className="size-4" />
                    Visualisasi 32-Bit Biner (Network vs Host)
                  </CardTitle>
                  <CardDescription>
                    {calculation.data.cidr} bit awal menentukan jaringan
                    (Network), {32 - calculation.data.cidr} bit sisanya
                    menentukan perangkat (Host).
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/30 bg-blue-500/15 px-2 py-1 font-medium text-blue-700 dark:text-blue-300">
                    <span className="size-2 rounded-full bg-blue-500" />
                    Network ({calculation.data.cidr} bit)
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2 py-1 font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    Host ({32 - calculation.data.cidr} bit)
                  </span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <BitRow
                label="IP Address (Biner)"
                octets={calculation.data.ipOctets}
              />
              <BitRow
                label="Subnet Mask (Biner)"
                octets={calculation.data.maskOctets}
              />
              <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">IP Biner: </span>
                  <span className="font-semibold">
                    {calculation.data.ipBinary}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Mask Biner: </span>
                  <span className="font-semibold">
                    {calculation.data.maskBinary}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Ringkasan Parameter Subnet
              </CardTitle>
              <CardDescription>
                Hasil perhitungan IPv4 untuk {calculation.data.ip}/
                {calculation.data.cidr}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-lg border">
                <table className="w-full text-sm">
                  <tbody className="divide-y">
                    {summaryRows.map((row) => (
                      <tr
                        key={row.label}
                        className="flex flex-col justify-between gap-1 px-4 py-2.5 sm:table-row"
                      >
                        <td className="font-medium text-muted-foreground sm:w-56 sm:px-4 sm:py-2.5">
                          {row.label}
                        </td>
                        <td className="font-mono font-semibold text-foreground sm:px-4 sm:py-2.5">
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Masukkan alamat IPv4 yang valid di atas untuk menampilkan hasil
            kalkulasi subnetting dan visualisasi bit biner.
          </CardContent>
        </Card>
      )}
    </div>
  )
}
