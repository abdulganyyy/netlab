/**
 * TypeScript interfaces untuk Modul 3 (Real Network Utilities)
 * Disinkronkan dengan Pydantic schemas di backend/app/schemas/*.py
 */

export interface HealthResponse {
  status: string
  service: string
  version: string
}

export interface PingRequest {
  host: string
  count?: number
}

export interface RttStats {
  min: number
  avg: number
  max: number
}

export type PingLogStatus = "reply" | "timeout" | "error"

export interface PingLogItem {
  seq: number
  ttl: number | null
  time_ms: number | null
  status: PingLogStatus
}

export interface PingResponse {
  host: string
  resolved_ip: string | null
  packets_transmitted: number
  packets_received: number
  packet_loss_percent: number
  rtt_ms: RttStats | null
  logs: PingLogItem[]
}

export type DnsRecordType = "A" | "AAAA" | "MX" | "TXT" | "NS"

export interface DnsLookupRequest {
  domain: string
  record_type?: DnsRecordType
}

export interface DnsRecordItem {
  value: string
  ttl: number | null
}

export interface DnsLookupResponse {
  domain: string
  record_type: DnsRecordType
  records: DnsRecordItem[]
  query_time_ms: number
}

export type PortStatus = "OPEN" | "CLOSED" | "TIMEOUT"

export interface PortCheckRequest {
  host: string
  port: number
  timeout_sec?: number
}

export interface PortCheckResponse {
  host: string
  resolved_ip: string
  port: number
  status: PortStatus
  latency_ms: number | null
  service_hint: string | null
}

export interface BackendErrorDetail {
  code: string
  message: string
  detail: string | null
}

export interface BackendErrorEnvelope {
  error: BackendErrorDetail
}

export type BackendConnectionState = "checking" | "online" | "offline"
