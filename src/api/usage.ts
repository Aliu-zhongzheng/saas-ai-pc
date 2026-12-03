import { request } from './http'

// ---------------------------------------------------------------------------
// Usage Summary — GET /usage/summary?period=YYYY-MM
// Mirrors EmitUsageSummaryAction::execute return structure exactly.
// ---------------------------------------------------------------------------

export interface UsageTotals {
  calls: number
  input_tokens: number
  output_tokens: number
  total_tokens: number
  billed_tokens: number
  cost: number
  non_billable_calls: number
}

export interface UsageByTypeRow {
  task_type: string
  calls: number
  total_tokens: number
  cost: number
  pct: number
}

export interface UsageByMemberRow {
  member_id: number
  member_name: string
  calls: number
  total_tokens: number
  cost: number
}

export interface UsageQuota {
  tokens_limit: number
  tokens_used: number
  tokens_left: number
  used_pct: number
}

export interface UsageBilling {
  client_used: number
  client_limit: number
  over_limit: boolean
  over_count: number
}

export interface UsageSummary {
  period: string
  totals: UsageTotals
  by_type: UsageByTypeRow[]
  by_member: UsageByMemberRow[]
  quota: UsageQuota
  /** 旧部署未返回此字段，调用方需判空 */
  billing?: UsageBilling
}

// ---------------------------------------------------------------------------
// Usage Trend — GET /usage/trend?days=7|30|90
// Mirrors EmitUsageTrendAction::execute return structure exactly.
// ---------------------------------------------------------------------------

export interface UsageTrendPoint {
  date: string
  calls: number
  total_tokens: number
  cost: number
}

export interface UsageTrend {
  days: 7 | 30 | 90
  granularity: 'day'
  points: UsageTrendPoint[]
}

// ---------------------------------------------------------------------------
// Usage Tasks — GET /usage/tasks
// Mirrors EmitUsageTasksAction::execute return structure exactly.
// ---------------------------------------------------------------------------

/** Legal AI task types — mirror App\Models\AiTask::TYPES */
export type AiTaskType =
  | 'ocr_extract'
  | 'voucher_summary'
  | 'risk_check'
  | 'kb_query'
  | 'kb_embedding'

/** Legal task statuses — mirror App\Models\AiTask::STATUSES */
export type AiTaskStatus = 1 | 2 | 3 | 4 | 5 | 6

export interface UsageTaskItem {
  id: number
  task_type: AiTaskType
  status: AiTaskStatus | null
  input_tokens: number
  output_tokens: number
  total_tokens: number
  cost: number
  is_billable: boolean
  occurred_at: string | null
}

export interface UsageTaskQuery {
  page?: number
  per_page?: number
  task_type?: AiTaskType
  status?: AiTaskStatus
}

export interface UsageTasksResult {
  items: UsageTaskItem[]
  page: number
  per_page: number
  total: number
  last_page: number
}

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

export function getUsageSummary(period?: string): Promise<UsageSummary> {
  return request.get('/usage/summary', period ? { period } : {})
}

export function getUsageTrend(days: 7 | 30 | 90): Promise<UsageTrend> {
  return request.get('/usage/trend', { days })
}

export function getUsageTasks(params?: UsageTaskQuery): Promise<UsageTasksResult> {
  return request.get('/usage/tasks', params ?? {})
}
