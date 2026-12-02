import { request } from './http'

// ---------------------------------------------------------------------------
// Types — mirror backend GET /tenant response exactly
// ---------------------------------------------------------------------------

export interface TenantContact {
  contact_name: string | null
  contact_phone: string | null
  contact_email: string | null
}

/** Quota entry: limit=0 means "no upper bound" */
export interface QuotaItem {
  limit: number
  used: number
}

export interface TenantQuotas {
  members: QuotaItem
  clients: QuotaItem
  documents: QuotaItem
  tokens: QuotaItem
  ai_concurrency: QuotaItem & {
    running: number
    queued: number
  }
  storage_mb: QuotaItem
}

export interface TenantDetail {
  id: number
  code: string
  name: string
  status: number
  plan_code: 'trial' | 'basic' | 'pro' | 'enterprise' | string
  billing_cycle: 1 | 2
  plan_started_at: string | null
  plan_expires_at: string | null
  contact: TenantContact
  quotas: TenantQuotas
}

// ---------------------------------------------------------------------------
// API function
// ---------------------------------------------------------------------------

/**
 * GET /tenant — returns the current tenant's full profile, billing info,
 * contact details, and quota usage (members / clients / documents / tokens
 * / ai_concurrency / storage_mb).
 */
export function getTenant() {
  return request.get<TenantDetail>('/tenant')
}
