import { request } from './http'
import type {
  DocumentDetailPayload,
  DocumentItem,
  ExportPayload,
  Paginated,
  ParseBatchResult,
  RiskFlagPayload,
  RiskFlagReviewResult,
  UploadSummary,
} from './types'

export interface DocumentQuery {
  client_id?: number
  period?: string // YYYY-MM
  status?: number
  doc_type?: string
  keyword?: string
  per_page?: number
  page?: number
}

export function listDocuments(q: DocumentQuery) {
  return request.get<Paginated<DocumentItem>>('/documents', q)
}

// multipart — axios sets boundary automatically, DO NOT set Content-Type by hand
export function uploadDocuments(form: FormData) {
  return request.post<UploadSummary>('/documents', form)
}

export function parseDocuments(ids: number[]) {
  return request.post<ParseBatchResult>('/documents/parse', { document_ids: ids })
}

export function parseOne(id: number) {
  return request.post<{ task_id: number; status: number }>(`/documents/${id}/parse`)
}

export function getDocumentDetail(id: number) {
  return request.get<DocumentDetailPayload>(`/documents/${id}`)
}

export function listRiskFlags(id: number) {
  return request.get<RiskFlagPayload>(`/documents/${id}/risk-flags`)
}

export function reviewDocument(id: number) {
  return request.put<{ status: number; reviewed_at: string }>(`/documents/${id}/review`)
}

export function fetchDocumentFile(id: number) {
  return request.getBlob(`/documents/${id}/file`)
}

export function reviewRiskFlag(id: number, flagId: number, status: 2 | 3, remark?: string) {
  return request.put<RiskFlagReviewResult>(`/documents/${id}/risk-flags/${flagId}`, {
    status,
    ...(remark !== undefined ? { remark } : {}),
  })
}

export function exportDocuments(p: ExportPayload) {
  return request.postBlob('/documents/export', p)
}
