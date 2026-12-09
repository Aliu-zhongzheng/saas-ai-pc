// MUST stay in sync with backend App\Http\Responses\ApiResponse::class

export interface ApiEnvelope<T> {
  code: number
  message: string
  data: T
  request_id: string
  timestamp: string
}

export interface Tenant {
  id: number
  code: string
  name: string
  short_name: string | null
  status: number
  plan_code: string
  plan_expires_at: string | null
}

export interface User {
  id: number
  name: string
  phone: string
  email: string | null
  avatar: string | null
  status: number
  created_at: string
}

export type Role = 'owner' | 'admin' | 'accountant' | 'reviewer' | 'viewer'

export interface TenantMember {
  id: number
  role: Role
  status: number
  is_default: boolean
  joined_at: string
  tenant?: Tenant
}

export interface AuthTokenPayload {
  token: string
  expires_at: string | null
  tenant: Tenant
  user: User
}

export interface MePayload {
  user: User
  member: TenantMember
  current_device: unknown | null
}

// ---------------------------------------------------------------------------
// Documents module
// ---------------------------------------------------------------------------

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  per_page: number
  last_page: number
}

export type DocumentStatus = 1 | 2 | 3 | 4 | 5

export interface DocumentItem {
  id: number
  client_id: number
  client_name?: string
  doc_type: string
  period: string
  file_name: string
  file_ext: string
  mime_type: string
  file_size: number
  source: string
  status: DocumentStatus
  risk_level: number
  risk_flag_count: number
  ocr_confidence: number | null
  missing_fields?: string[] | null
  invoice_no: string | null
  created_at: string
  reviewed_at?: string | null
}

export type UploadItemStatus = 'created' | 'duplicate' | 'restored' | 'failed' | 'skipped_quota'

export interface UploadItem {
  index: number
  file_name: string
  status: UploadItemStatus
  document_id: number | null
  code: number
  message: string | null
}

export interface UploadSummary {
  total: number
  created: number
  duplicate: number
  restored: number
  failed: number
  skipped_quota: number
  items: UploadItem[]
}

export interface ParseBatchResult {
  results: Array<{ document_id: number; task_id: number | null; error_code: number | null }>
  ok_count: number
  skip_count: number
}

export interface IntegrityCheck {
  rule: string
  pass: boolean
  amount?: number
  tax?: number
  sum?: number
  total?: number
  delta?: number
  message?: string
}

export interface DocumentParse {
  invoice_no: string | null
  invoice_date: string | null
  amount: number | null
  tax_amount: number | null
  tax_rate: number | null
  counterparty: string | null
  item_name: string | null
  ocr_confidence: number | null
  error_message: string | null
  error_code: number | null
  checks: IntegrityCheck[]
  source: string | null
  parser_version: string | null
  invoice_no_canonical: boolean | null
  _error: string | null
}

export interface DocumentUploadEvent {
  id: number
  action: string
  action_label: string | null
  client_id: number
  from_client_id: number | null
  to_client_id: number | null
  uploaded_by: number
  uploader_name?: string
  source: string | null
  reason: string | null
  ip: string | null
  created_at: string | null
}

export interface DocumentDetailPayload {
  document: DocumentItem
  parse: DocumentParse
  events: DocumentUploadEvent[]
}

export type RiskFlagStatus = 1 | 2 | 3

export interface RiskFlag {
  id: number
  rule_code: string
  rule_name?: string | null
  severity: number
  source: number | null
  category: string | null
  matched_field: string | null
  matched_content: string | null
  status: RiskFlagStatus
  handled_at?: string | null
  remark?: string | null
  created_at: string | null
}

export interface RiskFlagReviewResult {
  flag: RiskFlag
  risk_level: number
  risk_flag_count: number
  from_status: number
  to_status: number
  idempotent?: boolean
  reopened?: boolean
}

export interface RiskFlagPayload {
  summary: {
    risk_level: number
    risk_flag_count: number
    flags_by_category: Record<string, number>
    model_risk: 'ran' | 'skipped' | 'failed' | 'unrecorded' | 'pending' | 'not_run'
    skip_reason: string | null
  }
  flags: RiskFlag[]
}

export interface ExportPayload {
  mode: 'filter' | 'selection'
  client_id?: number
  period?: string
  status?: number
  doc_type?: string
  keyword?: string
  document_ids?: number[]
}
