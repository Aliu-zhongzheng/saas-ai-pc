import { request } from './http'
import type { Paginated } from './types'

// ---------------------------------------------------------------------------
// Types — mirror backend ClientResource / ClientDetailResource exactly
// ---------------------------------------------------------------------------

/** List DTO (ClientResource): fields present in GET /clients items */
export interface ClientBrief {
  id: number
  name: string
  credit_code: string | null
  taxpayer_type: 1 | 2
  accounting_standard: 1 | 2
  owner_member_id: number | null
  monthly_fee: number | null
  service_start_date: string | null
  service_end_date: string | null
  status: 0 | 1 | 2
}

/** Detail DTO (ClientDetailResource): full client including owner_name, document_count */
export interface ClientDetail {
  id: number
  name: string
  credit_code: string | null
  tax_no: string | null
  taxpayer_type: 1 | 2
  accounting_standard: 1 | 2
  industry: string | null
  legal_person: string | null
  contact_name: string | null
  contact_phone: string | null
  service_items: Array<'bookkeeping' | 'annual_report' | 'tax_filing'> | null
  monthly_fee: number | null
  service_start_date: string | null
  service_end_date: string | null
  owner_member_id: number | null
  owner_name: string | null
  status: 0 | 1 | 2
  remark: string | null
  document_count: number
  created_at: string
  updated_at: string
}

/** Filter params for GET /clients */
export interface ClientQuery {
  status?: 0 | 1 | 2
  taxpayer_type?: 1 | 2
  keyword?: string
  page?: number
  per_page?: number
}

/** Request body for POST /clients */
export interface CreateClientPayload {
  name: string
  credit_code?: string | null
  tax_no?: string | null
  taxpayer_type: 1 | 2
  industry?: string | null
  accounting_standard: 1 | 2
  legal_person?: string | null
  contact_name?: string | null
  contact_phone?: string | null
  service_items?: Array<'bookkeeping' | 'annual_report' | 'tax_filing'> | null
  monthly_fee?: number | null
  service_start_date?: string | null
  service_end_date?: string | null
  owner_member_id?: number | null
  status?: 0 | 1 | 2
  remark?: string | null
}

/** Request body for PUT /clients/{id} — partial update, all fields optional */
export type UpdateClientPayload = Partial<CreateClientPayload>

export interface DeleteClientResult {
  id: number
  deleted: true
}

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

/**
 * List clients. Backend only returns non-trashed rows (SoftDeletes default).
 * NOTE: backend GET /clients does NOT accept an `include_trashed` param,
 * so we cannot surface soft-deleted rows here — restore is only available via
 * API (see restoreClient) and cannot be driven from a row in the list.
 */
export function listClients(params?: ClientQuery | number) {
  // Backward compat: listClients(200) still works as "per_page shortcut"
  const query: Record<string, unknown> =
    typeof params === 'number'
      ? { per_page: params }
      : (params ?? {}) as Record<string, unknown>
  return request.get<Paginated<ClientBrief>>('/clients', query)
}

export function getClient(id: number) {
  return request.get<ClientDetail>(`/clients/${id}`)
}

export function createClient(payload: CreateClientPayload) {
  return request.post<ClientDetail>('/clients', payload)
}

export function updateClient(id: number, payload: UpdateClientPayload) {
  return request.put<ClientDetail>(`/clients/${id}`, payload)
}

export function deleteClient(id: number) {
  return request.delete<DeleteClientResult>(`/clients/${id}`)
}

/**
 * Restore a soft-deleted client. Backend path: POST /clients/{id}/restore.
 * UI limitation: the list endpoint does not expose soft-deleted rows, so
 * there is currently no row a user can click "Restore" on. This API is
 * exposed so that the capability is available once backend adds
 * include_trashed support.
 */
export function restoreClient(id: number) {
  return request.post<ClientDetail>(`/clients/${id}/restore`)
}
