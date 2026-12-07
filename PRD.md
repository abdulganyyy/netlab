# Product Requirements Document (PRD): NetLab — Platform Belajar Jaringan Komputer Interaktif

**Versi:** 1.0  
**Tanggal:** 7 Desember 2026  
**Status:** Draft Final (Phase 1 — Docs & Setup)  
**Tech Stack:** React + Vite, Tailwind CSS, shadcn/ui, React Flow (`@xyflow/react`), Zustand, Python + FastAPI

---

## 1. Ringkasan Proyek & Target Pengguna

### 1.1 Latar Belakang & Visi
Belajar jaringan komputer sering terasa abstrak jika hanya membaca teori (seperti menghitung bit biner subnet atau membayangkan alur paket), sementara *simulator* profesional seperti Cisco Packet Tracer terkadang terlalu berat dan kompleks untuk pemula yang hanya ingin memahami konsep fundamental.

**NetLab** adalah aplikasi web edukasi berbasis praktik langsung (*hands-on*) yang dirancang dengan pendekatan modular. Proyek ini juga berfungsi sebagai sarana *learning by doing* bagi pengembang untuk menguasai integrasi frontend modern (React Flow, Zustand, shadcn/ui) dengan layanan backend Python (FastAPI) serta konsep inti jaringan komputer secara bersamaan.

### 1.2 Tujuan Proyek
1. Menyediakan **1 aplikasi web terpadu** dengan 3 modul independen yang mencakup teori perhitungan IP, simulasi topologi/CLI sederhana, dan pengujian jaringan nyata.
2. Membantu pengguna memahami *mengapa* komunikasi jaringan berhasil atau gagal (misalnya salah subnet mask, kabel putus, gateway tidak cocok, atau port tertutup).
3. Menerapkan arsitektur modular agar setiap modul dapat dikembangkan, diuji, dan dirilis secara bertahap tanpa saling merusak.

### 1.3 Batasan Proyek (*Scope & Out-of-Scope*)
Agar proyek realistis dan tetap fokus pada konsep inti, batasan berikut ditetapkan:

| Termasuk dalam Scope (In-Scope) | Di Luar Scope (Out-of-Scope) |
| :--- | :--- |
| Subnetting IPv4 (CIDR `/0`–`/32`, biner, host range, quiz) | Subnetting IPv6 & VLSM otomatis kompleks (bisa jadi *future enhancement*) |
| Topologi dasar: PC, Switch (VLAN sederhana), Router (antar-subnet) | Protokol routing dinamis (OSPF, BGP, EIGRP), STP, atau simulasi paket level-byte (Wireshark) |
| CLI simulasi terbatas untuk diagnostik (`ping`, `ipconfig`, `show ...`) | Emulasi penuh Cisco IOS / sistem operasi jaringan nyata |
| Utilitas jaringan nyata via backend lokal (`ping`, DNS lookup, TCP port check) | *Port scanning* massal (seperti Nmap range scan), *traceroute* multi-hop mentah, atau fitur eksploitasi jaringan |
| Penyimpanan state di memori/localStorage (opsional export JSON) | Sistem akun user, autentikasi database, atau kolaborasi *real-time* multi-user |

### 1.4 Target Pengguna (Personas)
1. **Pembelajar Jaringan Pemula (Mahasiswa IT / Siswa TKJ / Career Switcher):** Membutuhkan visualisasi biner IP, latihan soal subnetting cepat, dan ruang aman untuk bereksperimen membangun topologi kecil tanpa takut merusak konfigurasi asli.
2. **Developer / Builder Proyek (Self-Learner):** Membutuhkan spesifikasi modular dengan batas tanggung jawab yang jelas antara logika *pure TypeScript* (Modul 1 & 2) dan *REST API* Python (Modul 3).

---

## 2. Arsitektur Sistem & Struktur Modul

### 2.1 Prinsip Arsitektur: Modular & Terisolasi
Aplikasi dirancang sebagai **Modular Frontend Monolith** dengan **1 Lightweight Backend Service** khusus untuk Modul 3:
* **Isolasi Modul:** Modul 1 dan Modul 2 berjalan **100% di browser** (*client-side*). Jika backend FastAPI belum dijalankan atau mati, Modul 1 dan Modul 2 tetap berfungsi normal tanpa error.
* **Pemisahan Logika & UI (*Separation of Concerns*):** Logika perhitungan IP (Modul 1) dan mesin simulasi paket/CLI (Modul 2) ditulis sebagai fungsi TypeScript murni (*pure functions*) terpisah dari komponen React, sehingga mudah dites secara unit.

### 2.2 Diagram Arsitektur & Alur Data

```mermaid
flowchart LR
    subgraph Browser ["Frontend (React + Vite + Tailwind + shadcn/ui)"]
        Nav["App Shell & Navigasi Modul"]
        M1["Modul 1: Subnetting\n(Local State + Pure TS Utils)"]
        M2UI["Modul 2: Kanvas React Flow\n& Panel CLI"]
        Zustand["Zustand Store\n(nodes, edges, selectedId, logs)"]
        SimEngine["Simulation Engine\n(Pure TS: L2/L3 Ping & CLI Parser)"]
        M3UI["Modul 3: Network Utilities UI"]

        Nav --> M1
        Nav --> M2UI
        Nav --> M3UI

        M2UI <-->|"Baca/Ubah Topologi & Config"| Zustand
        M2UI -->|"Kirim Perintah CLI"| SimEngine
        SimEngine <-->|"Baca State Perangkat & Kabel"| Zustand
    end

    subgraph Backend ["Backend Lokal / Terpisah (Python + FastAPI)"]
        API["FastAPI Endpoints\n(/api/health, /ping, /dns, /port-check)"]
        Validator["Pydantic Input Validator"]
        NetCalls["Python Network Execution\n(socket, dnspython / subprocess aman)"]

        API --> Validator --> NetCalls
    end

    M3UI <-->|"HTTP REST (JSON)"| API
```

### 2.3 Penjelasan Alur Data untuk Pemula
1. **Modul 1 (UI → Pure Functions):** Input IP dan CIDR dikirim ke fungsi kalkulasi IP (operasi bitwise di TypeScript). Hasil langsung dirender ke komponen UI tanpa perlu *global state* yang rumit.
2. **Modul 2 (UI ↔ Zustand ↔ React Flow):**
   * **Zustand** menjadi *single source of truth* (sumber data utama) untuk daftar perangkat (`nodes`), kabel (`edges`), dan perangkat yang sedang diklik (`selectedNodeId`).
   * **React Flow** hanya bertugas menggambar kanvas berdasarkan `nodes` dan `edges` dari Zustand, lalu melapor balik ke Zustand saat pengguna menggeser node atau menarik kabel baru.
   * Saat pengguna mengetik `ping 192.168.1.2` di terminal suatu PC, **CLI Parser** memanggil **Simulation Engine** yang membaca data topologi dari Zustand, memeriksa status kabel dan kecocokan subnet/gateway, lalu mengembalikan teks output ke log terminal perangkat tersebut.
3. **Modul 3 (UI ↔ FastAPI):** Browser tidak bisa mengirim paket ICMP `ping` atau membuka *raw TCP socket* langsung ke sembarang host karena batasan keamanan browser. Oleh karena itu, React mengirim request HTTP `POST` ke server **FastAPI**, FastAPI memvalidasi input memakai **Pydantic**, menjalankan pengecekan jaringan nyata di OS, lalu mengembalikan hasil JSON yang rapi ke tabel/log UI.

### 2.4 Struktur Direktori yang Direkomendasikan

```text
netlab/
├── PRD.md
├── frontend/
│   ├── src/
│   │   ├── components/ui/          # Komponen shadcn/ui (Button, Card, Input, Tabs, dll.)
│   │   ├── components/layout/      # Navbar, Sidebar, HealthIndicator backend
│   │   ├── modules/
│   │   │   ├── subnetting/         # Modul 1: calculator.ts, BinaryView, QuizView
│   │   │   ├── topology/           # Modul 2: store.ts (Zustand), engine.ts, Canvas, CliTerminal
│   │   │   └── utilities/          # Modul 3: api.ts, PingPanel, DnsPanel, PortCheckPanel
│   │   ├── App.tsx
│   │   └── main.tsx
│   └── package.json
└── backend/
    ├── app/
    │   ├── main.py                 # Entrypoint FastAPI + CORS config
    │   ├── schemas.py              # Model Request & Response Pydantic
    │   ├── routers/
    │   │   └── utils.py            # Endpoint /ping, /dns, /port-check
    │   └── services/
    │       └── network.py          # Implementasi logika jaringan nyata
    ├── requirements.txt
    └── tests/
```

---

## 3. Spesifikasi Fitur per Modul

### Modul 1: Subnetting Visualizer & Quiz (Frontend Only)

#### Deskripsi Fitur
Alat bantu interaktif untuk memahami struktur IPv4 dan CIDR secara visual, dilengkapi mode kuis untuk melatih kecepatan dan akurasi perhitungan jaringan.

#### User Stories
* **US-1.1:** Sebagai pelajar, saya ingin memasukkan alamat IP dan prefix CIDR (misal `192.168.1.10/26`) dan langsung melihat pemecahan bit biner (bagian Network vs Host) agar paham cara kerja subnet mask.
* **US-1.2:** Sebagai pelajar, saya ingin melihat tabel hasil perhitungan lengkap (Network ID, Broadcast Address, Subnet Mask desimal, Wildcard Mask, First/Last Usable Host, dan Total Usable Hosts) secara *real-time*.
* **US-1.3:** Sebagai pelajar, saya ingin mengerjakan kuis subnetting acak dengan pilihan tingkat kesulitan dan mendapat umpan balik instan beserta penjelasan singkat jika jawaban saya salah.

#### Acceptance Criteria (AC)
* **AC-1.1 (Kalkulasi & Validasi):**
  * **Given** pengguna berada di tab Visualizer, **When** memasukkan IP valid (contoh `192.168.10.45`) dan memilih CIDR `/24`–`/30`, **Then** UI menampilkan Network ID (`192.168.10.0`), Broadcast (`192.168.10.255`), Subnet Mask (`255.255.255.0`), rentang host (`192.168.10.1` – `192.168.10.254`), dan jumlah host usable (`254`) dalam waktu < 50ms tanpa reload halaman.
  * **Given** pengguna memasukkan IP tidak valid (contoh `999.168.1.1` atau `192.168.1`), **Then** input menampilkan pesan error inline yang jelas dan hasil kalkulasi tidak menghasilkan `NaN` atau crash.
* **AC-1.2 (Visualisasi Biner):**
  * **Given** IP dan CIDR valid dimasukkan, **Then** sistem menampilkan 32 bit IP dalam 4 oktet biner dengan warna berbeda antara bit **Network** (misal biru) dan bit **Host** (misal hijau/oranye), lengkap dengan baris pembanding biner Subnet Mask.
* **AC-1.3 (Edge Case CIDR):**
  * **Given** pengguna memilih `/31` atau `/32`, **Then** sistem tidak menampilkan rentang host yang salah (pada `/32` menampilkan `0` usable host / Single Host Route; pada `/31` menampilkan keterangan Point-to-Point RFC 3021 atau `0` host standar dengan penjelasan jelas).
* **AC-1.4 (Mode Quiz):**
  * **Given** pengguna memulai Quiz (Easy: `/24`, `/16`, `/8`; Medium: `/25`–`/30`; Hard: `/17`–`/23`), **When** pengguna mengirim jawaban untuk Network ID, Broadcast, dan Usable Host pertama/terakhir, **Then** sistem menilai benar/salah per kolom, memperbarui skor, dan menampilkan langkah pemecahan (*explanation*) untuk soal tersebut.

---

### Modul 2: Mini-Topology & CLI Simulator (Frontend Only)

#### Deskripsi Fitur
Kanvas topologi interaktif menggunakan React Flow yang terhubung ke Zustand untuk merancang jaringan kecil (PC, Switch, Router), mengonfigurasi IP/VLAN, dan melakukan *troubleshooting* lewat terminal CLI simulasi.

#### Perangkat & Kemampuan Minimal
1. **PC (End Device):** Memiliki 1 interface (`eth0`) dengan konfigurasi `ipAddress`, `subnetMask`, `defaultGateway`.
2. **Switch (Layer 2):** Memiliki beberapa port (misal `fa0/1` – `fa0/4`) dengan opsi konfigurasi **VLAN ID** per port (default VLAN `1`). Meneruskan frame hanya ke port tujuan yang status kabelnya `up` dan berada di VLAN yang sama (atau trunk sederhana).
3. **Router (Layer 3):** Memiliki minimal 2 interface (`gi0/0`, `gi0/1`), masing-masing dapat diberi IP Address & Subnet Mask berbeda serta status `up`/`down` (*shutdown* / *no shutdown*) untuk menghubungkan dua subnet berbeda.

#### Perintah CLI yang Didukung
* `help` — Menampilkan daftar perintah yang tersedia pada perangkat aktif.
* `clear` — Membersihkan layar terminal perangkat.
* `ipconfig` (pada PC) — Menampilkan IP Address, Subnet Mask, Default Gateway, dan status link (`Connected` / `Media Disconnected`).
* `show ip interface brief` (pada Router) — Menampilkan daftar interface, IP, dan status (`up`/`down`).
* `show vlan brief` (pada Switch) — Menampilkan daftar port dan VLAN ID yang terpasang.
* `ping <target-ip>` (pada PC dan Router) — Menjalankan simulasi konektivitas L2 + L3 beserta alasan kegagalan yang edukatif.
* `toggle link` (via UI pada kabel/port) — Memutus/menyambung kabel sementara (*link down* / *link up*) untuk latihan skenario *troubleshooting*.

#### User Stories
* **US-2.1:** Sebagai pengguna, saya ingin menambahkan PC, Switch, dan Router ke kanvas, menggeser posisinya, serta menghubungkannya dengan kabel visual.
* **US-2.2:** Sebagai pengguna, saya ingin mengklik salah satu perangkat atau kabel untuk mengedit IP, Subnet Mask, Gateway, VLAN port, atau memutus status kabel.
* **US-2.3:** Sebagai pengguna, saya ingin membuka terminal CLI pada PC/Router dan menjalankan `ping` untuk melihat apakah paket berhasil sampai atau gagal beserta penyebab spesifiknya.
* **US-2.4:** Sebagai pengguna, saya ingin memuat *preset lab* siap pakai (misal: *"Lab 1: Salah Subnet"*, *"Lab 2: Kabel Putus"*, *"Lab 3: Beda Subnet Tanpa Gateway"*) untuk langsung berlatih *troubleshooting*.

#### Acceptance Criteria (AC)
* **AC-2.1 (Kanvas & Manajemen Node/Edge):**
  * **Given** pengguna berada di Modul 2, **When** menekan tombol tambah `PC`, `Switch`, atau `Router`, **Then** node muncul di kanvas React Flow dengan ID dan label unik (misal `PC-1`, `SW-1`, `R-1`) dan tersimpan di Zustand.
  * **Given** pengguna menarik garis dari port perangkat A ke perangkat B, **Then** kabel terbentuk dengan status default `up`; perangkat tidak boleh terhubung ke dirinya sendiri (*self-loop* ditolak).
* **AC-2.2 (Simulasi Ping — Skenario Sukses):**
  * **Given** `PC-1` (`192.168.1.10/24`) terhubung ke `SW-1` lalu ke `PC-2` (`192.168.1.20/24`) dengan semua kabel `up` dan VLAN sama, **When** menjalankan `ping 192.168.1.20` di CLI `PC-1`, **Then** terminal menampilkan 4 baris balasan sukses (`Reply from 192.168.1.20: bytes=32 time<1ms TTL=64`) dan ringkasan `0% loss`.
  * **Given** `PC-1` (`192.168.1.10/24`, GW `192.168.1.1`) dan `PC-2` (`192.168.2.10/24`, GW `192.168.2.1`) terhubung lewat `R-1` dengan masing-masing interface Router sesuai IP gateway dan status `up`, **When** menjalankan `ping 192.168.2.10` dari `PC-1`, **Then** `ping` berhasil dengan TTL berkurang (`TTL=63`).
* **AC-2.3 (Simulasi Ping — Skenario Troubleshooting/Gagal):**
  * **Given** kabel antara `PC-1` dan `SW-1` diset `down` (putus), **When** menjalankan `ping`, **Then** output menampilkan `Request timed out` atau `Transmit failed: Link is down` (dan hint edukatif: *"Periksa koneksi kabel pada interface eth0"*).
  * **Given** `PC-1` (`192.168.1.10/24`) dan `PC-2` (`192.168.2.10/24`) terhubung ke `SW-1` tanpa Router (atau `PC-1` tidak punya Default Gateway), **When** menjalankan `ping 192.168.2.10`, **Then** output gagal dengan pesan `Destination host unreachable` / `No route to host (cek Default Gateway atau Router)`.
  * **Given** `PC-1` terhubung ke port `fa0/1` (VLAN 10) dan `PC-2` ke `fa0/2` (VLAN 20) pada Switch tanpa Router, **When** menjalankan `ping`, **Then** gagal dengan keterangan isolasi VLAN berbeda.
  * **Given** dua perangkat memiliki IP yang identik di segmen yang sama, **Then** panel konfigurasi menampilkan badge peringatan **IP Conflict**.

---

### Modul 3: Real Network Utilities (Full-Stack: React + FastAPI)

#### Deskripsi Fitur
Antarmuka web yang terhubung ke backend Python FastAPI lokal untuk mengeksekusi diagnosa jaringan nyata ke domain atau IP publik/lokal secara aman, lalu menampilkan hasilnya dalam tabel dan log terstruktur.

#### User Stories
* **US-3.1:** Sebagai pengguna, saya ingin melihat indikator status koneksi backend (Online/Offline) di halaman Modul 3 sehingga tahu apakah server FastAPI sudah menyala.
* **US-3.2:** Sebagai pengguna, saya ingin menjalankan **Ping** nyata ke suatu domain/IP (misal `8.8.8.8` atau `google.com`) dengan jumlah paket terbatas (1–5 kali) dan melihat *latency* (min/avg/max ms) serta *packet loss*.
* **US-3.3:** Sebagai pengguna, saya ingin melakukan **DNS Lookup** (record `A`, `AAAA`, `MX`, `TXT`, `NS`) terhadap sebuah domain dan melihat hasilnya dalam tabel rapi.
* **US-3.4:** Sebagai pengguna, saya ingin melakukan **Port Check** sederhana ke satu host dan port spesifik (misal `example.com` port `443` atau `localhost` port `8000`) untuk melihat status `OPEN`, `CLOSED`, atau `TIMEOUT`.

#### Acceptance Criteria (AC)
* **AC-3.1 (Status Backend & Fallback):**
  * **Given** backend FastAPI tidak berjalan, **When** pengguna membuka Modul 3, **Then** aplikasi tetap tidak crash, menampilkan banner status *"Backend Lokal Tidak Terhubung"* beserta petunjuk singkat menjalankan `uvicorn`, dan menonaktifkan tombol eksekusi.
* **AC-3.2 (Real Ping):**
  * **Given** pengguna memasukkan target valid `1.1.1.1` dengan `count = 4`, **When** menekan `Run Ping`, **Then** backend menjalankan ping maksimal 4 paket, mengembalikan status per paket + statistik ringkas, dan menampilkannya di tabel/log UI dalam batas timeout maksimal 10 detik.
  * **Given** pengguna memasukkan karakter ilegal seperti `8.8.8.8; rm -rf /` atau `8.8.8.8 && dir`, **Then** validasi Frontend & Pydantic Backend langsung menolak request dengan status `422 Unprocessable Entity` / pesan error *"Format host tidak valid"*.
* **AC-3.3 (DNS Lookup):**
  * **Given** pengguna memasukkan domain `google.com` dan memilih tipe `A` atau `MX`, **When** menekan `Lookup`, **Then** tabel menampilkan daftar record DNS lengkap dengan nilai dan TTL (jika tersedia). Jika domain tidak ada (`NXDOMAIN`), UI menampilkan pesan informatif bukan error sistem 500.
* **AC-3.4 (Port Check):**
  * **Given** pengguna memasukkan host dan port antara `1`–`65535`, **When** menekan `Check Port`, **Then** backend mencoba koneksi TCP dengan timeout ketat (misal 3 detik) dan mengembalikan status `OPEN` (bersama response time ms), `CLOSED`, atau `TIMEOUT`.

---

## 4. Rancangan Skema Data Dasar

### 4.1 Skema JSON Modul 2 (Zustand + React Flow)

Struktur state di Zustand dirancang agar kompatibel langsung dengan tipe `Node` dan `Edge` dari `@xyflow/react`:

```json
{
  "nodes": [
    {
      "id": "pc-1",
      "type": "pcNode",
      "position": { "x": 100, "y": 200 },
      "data": {
        "label": "PC-1",
        "deviceType": "PC",
        "interfaces": [
          {
            "id": "eth0",
            "name": "eth0",
            "ipAddress": "192.168.1.10",
            "subnetMask": "255.255.255.0",
            "adminUp": true
          }
        ],
        "defaultGateway": "192.168.1.1",
        "cliHistory": [
          { "command": "ipconfig", "output": "IP: 192.168.1.10/24 | GW: 192.168.1.1" }
        ]
      }
    },
    {
      "id": "sw-1",
      "type": "switchNode",
      "position": { "x": 320, "y": 200 },
      "data": {
        "label": "SW-1",
        "deviceType": "SWITCH",
        "ports": [
          { "id": "fa0/1", "name": "fa0/1", "vlanId": 1, "adminUp": true },
          { "id": "fa0/2", "name": "fa0/2", "vlanId": 1, "adminUp": true }
        ],
        "cliHistory": []
      }
    },
    {
      "id": "r-1",
      "type": "routerNode",
      "position": { "x": 540, "y": 200 },
      "data": {
        "label": "R-1",
        "deviceType": "ROUTER",
        "interfaces": [
          {
            "id": "gi0/0",
            "name": "gi0/0",
            "ipAddress": "192.168.1.1",
            "subnetMask": "255.255.255.0",
            "adminUp": true
          },
          {
            "id": "gi0/1",
            "name": "gi0/1",
            "ipAddress": "192.168.2.1",
            "subnetMask": "255.255.255.0",
            "adminUp": true
          }
        ],
        "cliHistory": []
      }
    }
  ],
  "edges": [
    {
      "id": "edge-pc1-sw1",
      "source": "pc-1",
      "sourceHandle": "eth0",
      "target": "sw-1",
      "targetHandle": "fa0/1",
      "data": {
        "status": "up",
        "cableType": "straight-through"
      }
    }
  ],
  "selectedElement": {
    "kind": "node",
    "id": "pc-1"
  }
}
```

### 4.2 Skema Request/Response API Modul 3 (FastAPI)

Base URL lokal default: `http://localhost:8000`

#### 1. Health Check
* **Endpoint:** `GET /api/health`
* **Response `200 OK`:**
```json
{
  "status": "ok",
  "service": "netlab-backend",
  "version": "1.0.0"
}
```

#### 2. Ping Utility
* **Endpoint:** `POST /api/utils/ping`
* **Request Body:**
```json
{
  "host": "1.1.1.1",
  "count": 4
}
```
* **Response `200 OK`:**
```json
{
  "host": "1.1.1.1",
  "resolved_ip": "1.1.1.1",
  "packets_transmitted": 4,
  "packets_received": 4,
  "packet_loss_percent": 0.0,
  "rtt_ms": {
    "min": 11.2,
    "avg": 12.8,
    "max": 14.5
  },
  "logs": [
    { "seq": 1, "ttl": 57, "time_ms": 14.5, "status": "reply" },
    { "seq": 2, "ttl": 57, "time_ms": 11.2, "status": "reply" },
    { "seq": 3, "ttl": 57, "time_ms": 12.4, "status": "reply" },
    { "seq": 4, "ttl": 57, "time_ms": 13.1, "status": "reply" }
  ]
}
```

#### 3. DNS Lookup Utility
* **Endpoint:** `POST /api/utils/dns`
* **Request Body:**
```json
{
  "domain": "example.com",
  "record_type": "A"
}
```
* **Response `200 OK`:**
```json
{
  "domain": "example.com",
  "record_type": "A",
  "records": [
    { "value": "93.184.216.34", "ttl": 3600 }
  ],
  "query_time_ms": 23.4
}
```

#### 4. Port Check Utility
* **Endpoint:** `POST /api/utils/port-check`
* **Request Body:**
```json
{
  "host": "example.com",
  "port": 443,
  "timeout_sec": 3
}
```
* **Response `200 OK`:**
```json
{
  "host": "example.com",
  "resolved_ip": "93.184.216.34",
  "port": 443,
  "status": "OPEN",
  "latency_ms": 18.7,
  "service_hint": "HTTPS"
}
```

#### 5. Format Error Standar (`400` / `422` / `504`)
```json
{
  "error": {
    "code": "INVALID_HOST",
    "message": "Hostname atau alamat IP tidak valid.",
    "detail": "Karakter khusus tidak diperbolehkan pada field host."
  }
}
```

---

## 5. Roadmap & Checklist Deliverable per Phase (Phase 1–6)

### Phase 1: Docs & Setup
* **Tujuan:** Menyiapkan fondasi proyek, standar kode, dan rancangan UI sebelum menulis logika bisnis.
* **Checklist Deliverable:**
  * [ ] Finalisasi dokumen `PRD.md` di root repositori.
  * [ ] Sketsa wireframe sederhana (layout navbar/tabs 3 modul, layout kanvas + inspector + CLI di Modul 2).
  * [ ] Inisialisasi Git repository (`.gitignore` untuk Node & Python).
  * [ ] Setup proyek Frontend: `Vite + React + TypeScript + Tailwind CSS + shadcn/ui` di folder `frontend/`.
  * [ ] Setup App Shell dengan navigasi antar-modul (Modul 1, Modul 2, Modul 3) dan halaman placeholder.
* **Definition of Done:** Aplikasi React berjalan di `localhost:5173`, perpindahan tab 3 modul lancar, komponen dasar shadcn/ui (`Button`, `Card`, `Input`, `Tabs`) terpasang.

### Phase 2: Frontend — Modul 1 (Subnetting Visualizer & Quiz)
* **Tujuan:** Menyelesaikan Modul 1 secara utuh termasuk unit test fungsi perhitungan IP.
* **Checklist Deliverable:**
  * [ ] Implementasi fungsi pure TypeScript kalkulasi IPv4 (`ipToLong`, `longToIp`, `calculateSubnet`) beserta validasi input IP & edge case `/31`, `/32`.
  * [ ] Tulis unit test (Vitest) untuk kalkulasi subnetting.
  * [ ] Bangun UI **Visualizer** (input IP + slider/dropdown CIDR + tabel hasil + visualisasi 32-bit biner warna-warni).
  * [ ] Bangun UI **Quiz Interaktif** (generator soal acak per tingkat kesulitan, form jawaban, skor, dan pembahasan).
* **Definition of Done:** Semua unit test kalkulasi subnet lulus, Visualizer dan Quiz dapat digunakan end-to-end tanpa bug validasi.

### Phase 3: Frontend — Modul 2 (Mini-Topology & CLI Simulator)
* **Tujuan:** Menguasai React Flow + Zustand dan membangun simulasi troubleshooting L2/L3.
* **Checklist Deliverable:**
  * [ ] Install `@xyflow/react` dan `zustand`; buat `useTopologyStore` (aksi: `addNode`, `onNodesChange`, `onEdgesChange`, `onConnect`, `updateNodeConfig`, `toggleEdgeStatus`, `loadPreset`, `resetCanvas`).
  * [ ] Buat custom node components (`PCNode`, `SwitchNode`, `RouterNode`) lengkap dengan handle port koneksi dan indikator IP/status.
  * [ ] Buat Panel Inspector (kanan) untuk edit IP, Subnet Mask, Gateway, VLAN port Switch, dan status kabel `up`/`down`.
  * [ ] Implementasi Simulation Engine (pure TypeScript): cek konektivitas fisik (DFS/BFS melalui kabel `up` dan VLAN cocok), cek L3 (same subnet vs default gateway + router forwarding), dan deteksi IP conflict.
  * [ ] Implementasi Terminal CLI (`help`, `clear`, `ipconfig`, `show ip interface brief`, `show vlan brief`, `ping <ip>`).
  * [ ] Tambahkan minimal 3 *Preset Lab Troubleshooting* + tombol Reset.
* **Definition of Done:** Pengguna dapat merangkai PC–Switch–Router, memutus kabel/salah gateway, lalu melihat penyebab gagalnya `ping` secara akurat di terminal CLI.

### Phase 4: Backend — Modul 3 (Python + FastAPI)
* **Tujuan:** Membangun REST API yang aman, tervalidasi, dan terstruktur untuk utilitas jaringan nyata.
* **Checklist Deliverable:**
  * [ ] Setup Python virtual environment (`venv`) dan install `fastapi`, `uvicorn`, `pydantic`, `dnspython`, `pytest`, `httpx`.
  * [ ] Buat Pydantic schemas dengan validasi ketat (regex/IP parser untuk host, batas `count` ping `1..5`, batas port `1..65535`, timeout maksimal).
  * [ ] Implementasi service & endpoint `GET /api/health`, `POST /api/utils/ping` (tanpa `shell=True`!), `POST /api/utils/dns`, dan `POST /api/utils/port-check`.
  * [ ] Konfigurasi CORS agar origin frontend (`localhost:5173` dan domain produksi nantinya) diizinkan.
  * [ ] Tulis unit/integration test API menggunakan FastAPI `TestClient` (termasuk test input berbahaya/invalid).
* **Definition of Done:** Dokumentasi interaktif Swagger (`/docs`) berjalan, seluruh endpoint mengembalikan skema JSON sesuai Section 4.2, dan `pytest` lulus.

### Phase 5: Integrasi FE-BE & Testing
* **Tujuan:** Menghubungkan antarmuka Modul 3 ke FastAPI dan menguji seluruh skenario normal maupun error.
* **Checklist Deliverable:**
  * [ ] Buat API client di Frontend menggunakan `VITE_API_BASE_URL` (default `http://localhost:8000`).
  * [ ] Bangun UI Modul 3 (tab Ping, DNS Lookup, Port Check) dengan tabel hasil, loading state, dan banner status backend Online/Offline.
  * [ ] Uji skenario error end-to-end: backend mati, domain tidak ditemukan (`NXDOMAIN`), port tertutup/timeout, input host invalid.
  * [ ] Uji regresi Modul 1 & Modul 2 untuk memastikan integrasi Modul 3 tidak mengganggu modul lain.
* **Definition of Done:** Semua fitur Modul 1–3 berjalan mulus dalam satu aplikasi; tidak ada unhandled promise rejection atau crash saat backend offline.

### Phase 6: Deployment
* **Tujuan:** Memublikasikan aplikasi agar bisa diakses publik dan mudah dijalankan oleh orang lain.
* **Checklist Deliverable:**
  * [ ] Deploy Frontend ke **Vercel** atau **Netlify** (pastikan Modul 1 & Modul 2 berfungsi 100% di URL produksi).
  * [ ] Siapkan opsi menjalankan Backend Modul 3:
    * **Opsi A (Lokal — Direkomendasikan untuk portofolio/learning):** Panduan lengkap di `README.md` menjalankan backend FastAPI lokal (`uvicorn app.main:app`) + input konfigurasi URL backend di UI jika diperlukan.
    * **Opsi B (Cloud — Opsional):** Buat `Dockerfile` untuk backend dan deploy ke Render/Railway/VPS. *(Catatan teknis: beberapa platform PaaS gratis memblokir paket ICMP keluar untuk `ping` mentah; jika memilih Opsi B, pastikan menguji apakah `ping` diizinkan atau siapkan pesan fallback jika ICMP dibatasi host).*
  * [ ] Finalisasi `README.md` (screenshot, arsitektur, cara instalasi FE & BE).
* **Definition of Done:** URL produksi Frontend aktif dan dapat diakses publik; dokumentasi menjalankan proyek dari nol terverifikasi.

---

## 6. Non-Functional Requirements (NFR)

### 6.1 Keamanan & Validasi Input (*Security & Input Validation*)
* **Anti Command Injection (Kritis di Modul 3):** Backend **dilarang keras** menggunakan `subprocess.run(..., shell=True)` saat menjalankan `ping`. Gunakan daftar argumen eksplisit (`["ping", "-c", str(count), safe_host]` atau `-n` di Windows) atau library Python seperti `icmplib` / TCP fallback, setelah host divalidasi hanya berupa IPv4 valid atau hostname RFC-compliant (`[a-zA-Z0-9.-]`).
* **Pembatasan Beban & Timeout:**
  * `ping` dibatasi maksimal `count = 5` dan timeout total maksimal `10 detik`.
  * `port-check` dibatasi hanya **1 port per request** dengan timeout maksimal `5 detik` (mencegah aplikasi dipakai sebagai *port scanner*).
* **Kebijakan Akses IP Privat (Opsional/Disarankan untuk Deploy Publik):** Jika backend di-deploy ke server publik (bukan localhost pengguna), blokir akses ke IP loopback/link-local/metadata cloud (`127.0.0.0/8`, `169.254.0.0/16`, `10.0.0.0/8`) untuk mencegah kerentanan SSRF.

### 6.2 Error Handling & Ketahanan (*Resilience*)
* **Graceful Degradation:** Kegagalan atau ketiadaan backend FastAPI tidak boleh memblokir akses ke Modul 1 dan Modul 2.
* **Format Error Konsisten:** Semua error HTTP (`400`, `422`, `504`, `500`) dari FastAPI dikembalikan dalam struktur JSON seragam (`error.code`, `error.message`, `error.detail`) agar mudah ditampilkan oleh Toast/Alert shadcn/ui.
* **Validasi Ganda:** Validasi input dilakukan di Frontend (untuk UX cepat) dan wajib diulang di Backend via Pydantic (untuk keamanan).

### 6.3 Isolasi Modul & Maintainability
* **Zero Cross-Module Coupling:** Modul 1 tidak boleh mengimpor state dari Modul 2, dan Modul 2 tidak boleh bergantung pada API Modul 3. Ketiga modul hanya berbagi komponen UI dasar (`components/ui/*`) dan App Shell.
* **Cross-Platform Backend:** Jika Modul 3 memakai perintah OS `ping`, backend harus mendeteksi OS (`platform.system()`) untuk menyesuaikan flag (`-n` di Windows vs `-c` di Linux/macOS) dan *parser* outputnya, sehingga berjalan lancar baik saat development di Windows maupun saat deploy di container Linux.

### 6.4 Performa & Pengalaman Pengguna (UX)
* **Responsivitas UI:** Perhitungan subnetting (Modul 1) dan eksekusi CLI simulasi (Modul 2) harus terasa instan (< 100ms).
* **State Persistence Ringan (Opsional):** Topologi terakhir di Modul 2 dapat disimpan otomatis ke `localStorage` via middleware `persist` Zustand agar pekerjaan pengguna tidak hilang saat browser di-refresh (disertai tombol *Reset Lab*).
