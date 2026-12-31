import { useMemo, useState, type ReactNode } from "react"
import {
  AlertCircle,
  Binary,
  BookOpen,
  HelpCircle,
  Info,
  Network,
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  buildSubnetStepGuide,
  calculateSubnet,
  cidrToMaskLong,
  longToIp,
  type BinaryOctet,
  type SubnetResult,
} from "./calculator"

const QUICK_CIDRS = [24, 26, 28, 30, 31, 32] as const
const ALL_CIDRS = Array.from({ length: 33 }, (_, i) => i)
const BIT_WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1] as const

function TermTooltip({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false)

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={`Penjelasan ${label}`}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <HelpCircle className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" align="start">
        {text}
      </TooltipContent>
    </Tooltip>
  )
}

function BitRow({
  label,
  octets,
  showWeights = false,
}: {
  label: string
  octets: BinaryOctet[]
  showWeights?: boolean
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
            {showWeights && (
              <div
                aria-hidden="true"
                className="mb-1 grid grid-cols-8 gap-1 select-none"
              >
                {BIT_WEIGHTS.map((weight, bitIdx) => {
                  const isOne = octet.bits[bitIdx]?.value === "1"
                  return (
                    <span
                      key={weight}
                      className={
                        isOne
                          ? "text-center font-mono text-[10px] font-medium leading-none tabular-nums text-foreground/85"
                          : "text-center font-mono text-[10px] leading-none tabular-nums text-muted-foreground/45"
                      }
                    >
                      {weight}
                    </span>
                  )
                })}
              </div>
            )}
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

function StepGuideItem({
  stepNumber,
  title,
  children,
}: {
  stepNumber: number
  title: string
  children: ReactNode
}) {
  return (
    <div className="rounded-lg border bg-muted/20 p-4">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
          {stepNumber}
        </span>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      <div className="space-y-2.5 pl-8 text-sm text-muted-foreground">
        {children}
      </div>
    </div>
  )
}

function SubnetStepGuideCard({ result }: { result: SubnetResult }) {
  const guide = useMemo(() => buildSubnetStepGuide(result), [result])

  const previewMultiples = useMemo(() => {
    if (guide.allBlockMultiples.length <= 8) {
      return { items: guide.allBlockMultiples, truncated: false, last: null }
    }
    return {
      items: guide.allBlockMultiples.slice(0, 4),
      truncated: true,
      last: guide.allBlockMultiples[guide.allBlockMultiples.length - 1],
    }
  }, [guide.allBlockMultiples])

  const localWindow = useMemo(() => {
    if (guide.blockSize === 256 || guide.blockSize === 1) return []
    const prev = guide.blockStart - guide.blockSize
    const windowItems = [
      prev >= 0 ? prev : null,
      guide.blockStart,
      guide.nextBlockStart < 256 ? guide.nextBlockStart : null,
    ].filter((val): val is number => val !== null)
    return windowItems
  }, [guide.blockSize, guide.blockStart, guide.nextBlockStart])

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="size-4" />
              Panduan Langkah Hitung (Step-by-Step)
            </CardTitle>
            <CardDescription>
              Cara menghitung manual subnet untuk{" "}
              <span className="font-mono font-medium text-foreground">
                {result.ip}/{result.cidr}
              </span>{" "}
              langkah demi langkah.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono">
            Oktet Menarik: Oktet ke-{guide.interestingOctetNumber}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <StepGuideItem stepNumber={1} title="Pahami Prefix &amp; Bit Host">
          <p>
            Prefix{" "}
            <span className="font-mono font-semibold text-foreground">
              /{guide.networkBits}
            </span>{" "}
            artinya ada{" "}
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {guide.networkBits} bit Network
            </span>{" "}
            (dikunci) dan sisanya{" "}
            <span className="font-mono text-foreground">
              32 - {guide.networkBits} = {guide.hostBits}
            </span>{" "}
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              bit Host
            </span>{" "}
            (bisa dipakai untuk alamat perangkat).
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
              <div className="text-muted-foreground">Jumlah IP Total</div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">
                2<sup>{guide.hostBits}</sup> ={" "}
                {guide.totalAddresses.toLocaleString("id-ID")} alamat
              </div>
            </div>
            <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
              <div className="text-muted-foreground">Usable Host</div>
              {guide.hostMode === "standard" && (
                <div className="mt-0.5 font-mono font-semibold text-foreground">
                  2<sup>{guide.hostBits}</sup> - 2 ={" "}
                  {guide.totalUsableHosts.toLocaleString("id-ID")} host
                </div>
              )}
              {guide.hostMode === "point-to-point" && (
                <div className="mt-0.5 font-mono font-semibold text-foreground">
                  2<sup>1</sup> = 2 host (khusus /31 RFC 3021, tanpa - 2)
                </div>
              )}
              {guide.hostMode === "host-route" && (
                <div className="mt-0.5 font-mono font-semibold text-foreground">
                  0 usable host dalam subnet (hanya 1 IP tunggal)
                </div>
              )}
            </div>
          </div>
          {guide.hostMode === "standard" && (
            <p className="text-xs">
              Kenapa dikurangi 2? Karena 1 alamat pertama dipakai untuk{" "}
              <span className="font-medium text-foreground">Network ID</span>{" "}
              dan 1 alamat terakhir untuk{" "}
              <span className="font-medium text-foreground">
                Broadcast Address
              </span>
              .
            </p>
          )}
        </StepGuideItem>

        <StepGuideItem
          stepNumber={2}
          title="Tentukan Oktet Menarik (Interesting Octet) &amp; Block Size"
        >
          {guide.hostMode === "host-route" ? (
            <p>
              Pada{" "}
              <span className="font-mono font-semibold text-foreground">
                /{result.cidr}
              </span>
              , seluruh 4 oktet Subnet Mask bernilai{" "}
              <span className="font-mono font-semibold text-foreground">
                255
              </span>{" "}
              sehingga tidak ada oktet yang dipecah lagi. Jika dilihat pada{" "}
              <span className="font-semibold text-foreground">
                Oktet ke-{guide.interestingOctetNumber}
              </span>{" "}
              (mask{" "}
              <span className="font-mono font-semibold text-foreground">
                {guide.maskInterestingOctet}
              </span>
              ), ukuran bloknya adalah{" "}
              <span className="font-mono font-semibold text-foreground">1</span>.
            </p>
          ) : (
            <p>
              Dari Subnet Mask{" "}
              <span className="font-mono font-semibold text-foreground">
                {result.subnetMask}
              </span>
              , oktet yang sedang dipecah adalah{" "}
              <span className="font-semibold text-foreground">
                Oktet ke-{guide.interestingOctetNumber}
              </span>{" "}
              dengan nilai desimal mask{" "}
              <span className="font-mono font-semibold text-foreground">
                {guide.maskInterestingOctet}
              </span>
              {guide.maskInterestingOctet === 0 &&
                " (artinya seluruh oktet ini memakai 1 blok penuh 0–255)"}
              .
            </p>
          )}

          <div className="rounded-md border bg-background/70 px-3 py-2 font-mono text-xs text-foreground">
            Block Size = 256 - {guide.maskInterestingOctet} ={" "}
            <span className="font-bold text-primary">{guide.blockSize}</span>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs">
              Deret kelipatan blok ({guide.allBlockMultiples.length} blok pada
              oktet ke-{guide.interestingOctetNumber}):
            </div>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
              {previewMultiples.items.map((multiple) => {
                const isActive = multiple === guide.blockStart
                return (
                  <span
                    key={multiple}
                    className={
                      isActive
                        ? "rounded border border-primary/40 bg-primary/15 px-2 py-0.5 font-bold text-primary"
                        : "rounded border bg-background px-2 py-0.5 text-foreground"
                    }
                  >
                    {multiple}
                  </span>
                )
              })}
              {previewMultiples.truncated && (
                <>
                  <span className="px-1 text-muted-foreground">...</span>
                  {previewMultiples.last !== null && (
                    <span
                      className={
                        previewMultiples.last === guide.blockStart
                          ? "rounded border border-primary/40 bg-primary/15 px-2 py-0.5 font-bold text-primary"
                          : "rounded border bg-background px-2 py-0.5 text-foreground"
                      }
                    >
                      {previewMultiples.last}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </StepGuideItem>

        <StepGuideItem
          stepNumber={3}
          title="Cari Network ID &amp; Broadcast Address"
        >
          {guide.hostMode === "host-route" ? (
            <p>
              Karena{" "}
              <span className="font-mono font-semibold text-foreground">
                Block Size = 1
              </span>
              , setiap angka IP berdiri sendiri sebagai blok tunggal. Nilai
              oktet ke-4 adalah{" "}
              <span className="font-mono font-semibold text-foreground">
                {guide.ipInterestingOctet}
              </span>
              , maka Network ID sekaligus Broadcast Address berada tepat di{" "}
              <span className="font-mono font-semibold text-foreground">
                {result.ip}
              </span>
              .
            </p>
          ) : (
            <>
              <p>
                Lihat nilai IP kamu di{" "}
                <span className="font-semibold text-foreground">
                  Oktet ke-{guide.interestingOctetNumber}
                </span>
                , yaitu{" "}
                <span className="font-mono font-semibold text-foreground">
                  {guide.ipInterestingOctet}
                </span>
                . Kelipatan{" "}
                <span className="font-mono font-semibold text-foreground">
                  {guide.blockSize}
                </span>{" "}
                terbesar yang masih &le;{" "}
                <span className="font-mono font-semibold text-foreground">
                  {guide.ipInterestingOctet}
                </span>{" "}
                adalah{" "}
                <span className="font-mono font-semibold text-primary">
                  {guide.blockStart}
                </span>
                . Jadi, IP ini masuk ke blok{" "}
                <span className="font-mono font-semibold text-primary">
                  {guide.blockStart}
                </span>
                .
              </p>

              {localWindow.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span>Posisi blok di sekitar IP:</span>
                  {localWindow.map((val) => (
                    <span
                      key={val}
                      className={
                        val === guide.blockStart
                          ? "rounded border border-primary/40 bg-primary/15 px-2 py-0.5 font-mono font-bold text-primary"
                          : "rounded border bg-background px-2 py-0.5 font-mono text-muted-foreground"
                      }
                    >
                      {val}
                    </span>
                  ))}
                </div>
              )}

              <p>
                {guide.hostMode === "point-to-point" ? (
                  <>
                    Untuk mencari batas akhir blok{" "}
                    <span className="font-medium text-foreground">
                      (Peer ke-2 tanpa Broadcast RFC 3021)
                    </span>
                    , hitung{" "}
                  </>
                ) : (
                  <>
                    Untuk mencari batas atas (Broadcast), hitung{" "}
                    <span className="font-medium text-foreground">
                      blok berikutnya - 1
                    </span>
                    :{" "}
                  </>
                )}
                blok berikutnya dimulai di{" "}
                <span className="font-mono text-foreground">
                  {guide.blockStart} + {guide.blockSize} ={" "}
                  {guide.nextBlockStart}
                </span>
                , sehingga batas akhir oktet ke-{guide.interestingOctetNumber}{" "}
                adalah{" "}
                <span className="font-mono font-semibold text-foreground">
                  {guide.nextBlockStart} - 1 = {guide.blockEnd}
                </span>
                .
              </p>

              {guide.interestingOctetNumber < 4 && (
                <p className="text-xs">
                  Catatan: Karena yang dipecah adalah Oktet ke-
                  {guide.interestingOctetNumber},{" "}
                  {guide.interestingOctetNumber > 1 &&
                    "oktet di sebelah kirinya tetap mengikuti IP input, sedangkan "}
                  oktet di sebelah kanannya otomatis menjadi{" "}
                  <span className="font-mono font-semibold text-foreground">
                    0
                  </span>{" "}
                  untuk Network ID dan{" "}
                  <span className="font-mono font-semibold text-foreground">
                    255
                  </span>{" "}
                  untuk Broadcast.
                </p>
              )}
            </>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
              <div className="text-muted-foreground">Network ID</div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">
                {result.networkId}
              </div>
            </div>
            <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
              <div className="text-muted-foreground">
                {guide.hostMode === "point-to-point"
                  ? "Peer ke-2 (Tanpa Broadcast RFC 3021)"
                  : "Broadcast Address"}
              </div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">
                {guide.hostMode === "host-route"
                  ? "Tidak ada (Single Host Route)"
                  : result.broadcastAddress}
              </div>
            </div>
          </div>
        </StepGuideItem>

        <StepGuideItem stepNumber={4} title="Tentukan Rentang Usable Host">
          {guide.hostMode === "standard" && (
            <>
              <p>
                Gunakan aturan{" "}
                <span className="font-mono font-semibold text-foreground">
                  First Host = Network ID + 1
                </span>{" "}
                dan{" "}
                <span className="font-mono font-semibold text-foreground">
                  Last Host = Broadcast - 1
                </span>
                , karena alamat pertama dan terakhir sudah dipakai untuk Network
                ID dan Broadcast.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
                  <div className="text-muted-foreground">
                    First Host ({result.networkId} + 1)
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-foreground">
                    {result.firstUsableHost}
                  </div>
                </div>
                <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
                  <div className="text-muted-foreground">
                    Last Host ({result.broadcastAddress} - 1)
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-foreground">
                    {result.lastUsableHost}
                  </div>
                </div>
              </div>
            </>
          )}

          {guide.hostMode === "point-to-point" && (
            <>
              <p>
                <span className="font-semibold text-foreground">
                  Aturan khusus /31 (RFC 3021):
                </span>{" "}
                Karena cuma ada 2 alamat total (
                <span className="font-mono text-foreground">
                  {result.networkId}
                </span>{" "}
                dan{" "}
                <span className="font-mono text-foreground">
                  {result.broadcastAddress}
                </span>
                ), aturan normal <span className="font-mono">+1 / -1</span>{" "}
                tidak dipakai karena hasilnya akan habis (0 host). Untuk jalur{" "}
                <span className="italic">point-to-point</span> langsung antar 2
                router, kedua IP tersebut langsung dipakai sebagai First Host
                dan Last Host tanpa alamat broadcast terpisah.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
                  <div className="text-muted-foreground">First Host</div>
                  <div className="mt-0.5 font-mono font-semibold text-foreground">
                    {result.firstUsableHost}
                  </div>
                </div>
                <div className="rounded-md border bg-background/70 px-3 py-2 text-xs">
                  <div className="text-muted-foreground">Last Host</div>
                  <div className="mt-0.5 font-mono font-semibold text-foreground">
                    {result.lastUsableHost}
                  </div>
                </div>
              </div>
            </>
          )}

          {guide.hostMode === "host-route" && (
            <p>
              <span className="font-semibold text-foreground">
                Aturan khusus /32 (Single Host Route):
              </span>{" "}
              Karena semua 32 bit dikunci (0 bit Host), tidak ada rentang First
              Host maupun Last Host (0 usable host dalam subnet). Prefix{" "}
              <span className="font-mono text-foreground">/32</span> dipakai
              untuk menunjuk tepat satu alamat IP spesifik (
              <span className="font-mono font-semibold text-foreground">
                {result.ip}
              </span>
              ), misalnya untuk IP <span className="italic">loopback</span> atau
              aturan <span className="italic">routing/firewall</span>.
            </p>
          )}
        </StepGuideItem>
      </CardContent>
    </Card>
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
      {
        label: "Network ID",
        value: `${data.networkId}/${data.cidr}`,
        tooltip:
          "Alamat pertama yang menjadi identitas jaringan ini (tidak bisa dipakai sebagai alamat perangkat).",
      },
      {
        label:
          data.hostMode === "point-to-point"
            ? "Alamat Akhir (Peer-2 / RFC 3021)"
            : "Broadcast Address",
        value:
          data.hostMode === "host-route"
            ? "Tidak ada (Single Host Route)"
            : data.broadcastAddress,
        tooltip:
          data.hostMode === "point-to-point"
            ? "Alamat kedua pada link point-to-point /31 (RFC 3021); langsung dipakai host tanpa alamat broadcast terpisah."
            : "Alamat teriak untuk mengirim pesan ke semua perangkat di jaringan ini sekaligus.",
      },
      {
        label: "Subnet Mask",
        value: data.subnetMask,
        tooltip:
          "Pola bit 1 (Network) dan 0 (Host) untuk memisahkan identitas jaringan dan alamat perangkat.",
      },
      {
        label: "Wildcard Mask",
        value: data.wildcardMask,
        tooltip:
          "Kebalikan dari Subnet Mask; menandai bit mana yang boleh berubah (sering dipakai di ACL/routing).",
      },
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
                name="ipv4"
                value={ipInput}
                onChange={(e) => setIpInput(e.target.value)}
                placeholder="Contoh: 192.168.10.45"
                aria-invalid={!calculation.ok}
                aria-describedby={!calculation.ok ? "ipv4-error" : undefined}
                className="font-mono"
              />
              {!calculation.ok && (
                <p
                  id="ipv4-error"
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
                  /{cidr} ·{" "}
                  {calculation.ok
                    ? calculation.data.subnetMask
                    : longToIp(cidrToMaskLong(cidr))}
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <input
                  id="cidr-slider"
                  name="cidrSlider"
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
                  name="cidr"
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
                showWeights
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
              <div className="flex items-start gap-2.5 rounded-lg border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0 text-primary" />
                <p>
                  <span className="font-semibold text-foreground">
                    Cara membaca warna &amp; bit:
                  </span>{" "}
                  Lihat baris{" "}
                  <span className="font-medium text-foreground">
                    Subnet Mask (Biner)
                  </span>
                  . Bit bernilai{" "}
                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                    1
                  </span>{" "}
                  berwarna{" "}
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    biru (Network)
                  </span>{" "}
                  artinya posisi bit tersebut{" "}
                  <span className="font-medium text-foreground">
                    dikunci / tetap
                  </span>{" "}
                  sebagai identitas jaringan. Bit bernilai{" "}
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    0
                  </span>{" "}
                  berwarna{" "}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    hijau (Host)
                  </span>{" "}
                  artinya angkanya{" "}
                  <span className="font-medium text-foreground">
                    bisa berubah-ubah
                  </span>{" "}
                  dari semua 0 sampai semua 1 untuk alamat perangkat.
                </p>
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
              <TooltipProvider>
                <div className="overflow-hidden rounded-lg border">
                  <table className="w-full text-sm">
                    <tbody className="divide-y">
                      {summaryRows.map((row) => (
                        <tr
                          key={row.label}
                          className="flex flex-col justify-between gap-1 px-4 py-2.5 sm:table-row"
                        >
                          <td className="font-medium text-muted-foreground sm:w-56 sm:px-4 sm:py-2.5">
                            <div className="inline-flex items-center gap-1.5">
                              <span>{row.label}</span>
                              {row.tooltip && (
                                <TermTooltip
                                  label={row.label}
                                  text={row.tooltip}
                                />
                              )}
                            </div>
                          </td>
                          <td className="font-mono font-semibold text-foreground sm:px-4 sm:py-2.5">
                            {row.value}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </TooltipProvider>
            </CardContent>
          </Card>

          <SubnetStepGuideCard result={calculation.data} />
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
