// Knowledge base API — contract source: docs/features/09-kb.md (stage 1 slice + stage 2 Q&A).
// 后端：KbDocumentController（CRUD）+ KbQueryController（问答，同步执行）。

import { request } from './http'
import type { Paginated } from './types'

export type KbCategory = 'tax' | 'accounting' | 'registration' | 'qa'
export type KbDocType = 'file' | 'qa_pair'
export type KbVisibility = 1 | 2 // 1 = 全租户可见, 2 = 指定客户可见
export type KbStatus = 1 | 2 | 3 | 4 // 1 待处理 / 2 处理中 / 3 就绪 / 4 失败

export interface KbDocumentItem {
  id: number
  title: string
  category: KbCategory
  doc_type: KbDocType
  chunk_count: number
  token_count: number
  status: KbStatus
  visibility: KbVisibility
  client_id: number | null
  version: number
  created_at: string | null
  updated_at: string | null
}

export interface KbChunk {
  id: number
  seq: number
  content: string
  token_count: number
}

export interface KbDocumentDetail {
  document: KbDocumentItem
  chunks: KbChunk[]
  total_chunks: number
}

export interface KbListQuery {
  category?: KbCategory
  status?: KbStatus
  keyword?: string
  page?: number
  per_page?: number
}

// 上传/新建是二选一：文件（.txt/.md）或多段问答对，后端 doc_type 区分。
export interface KbCreateFilePayload {
  doc_type: 'file'
  title: string
  category: KbCategory
  visibility: KbVisibility
  client_id?: number
  file: File
}

export interface KbCreateQaPayload {
  doc_type: 'qa_pair'
  title: string
  category: KbCategory
  visibility: KbVisibility
  client_id?: number
  question: string
  answer: string
}

export type KbCreatePayload = KbCreateFilePayload | KbCreateQaPayload

export interface KbCitation {
  chunk_id: number
  kb_document_id: number
  title: string
  content: string
  score: number
}

/** no_match / no_evidence 时 answer=null 且 citations=[]，属于正常返回，不是错误。 */
export interface KbQueryResult {
  answer: string | null
  citations: KbCitation[]
  hit: boolean
  reason: 'no_match' | 'no_evidence' | null
  task_id: number | null
  tokens: { input: number; output: number; total: number }
  disclaimer: string
}

export function listKbDocuments(params: KbListQuery = {}) {
  return request.get<Paginated<KbDocumentItem>>('/kb/documents', params)
}

export function getKbDocument(id: number) {
  return request.get<KbDocumentDetail>(`/kb/documents/${id}`)
}

export function deleteKbDocument(id: number) {
  return request.delete<{ id: number; deleted: boolean }>(`/kb/documents/${id}`)
}

// multipart 只用于文件；axios 自己设置 boundary，不要手写 Content-Type
export function createKbDocument(payload: KbCreatePayload) {
  if (payload.doc_type === 'file') {
    const form = new FormData()
    form.append('doc_type', payload.doc_type)
    form.append('title', payload.title)
    form.append('category', payload.category)
    form.append('visibility', String(payload.visibility))
    if (payload.visibility === 2 && payload.client_id) {
      form.append('client_id', String(payload.client_id))
    }
    form.append('file', payload.file)
    return request.post<KbDocumentItem>('/kb/documents', form)
  }
  return request.post<KbDocumentItem>('/kb/documents', {
    doc_type: payload.doc_type,
    title: payload.title,
    category: payload.category,
    visibility: payload.visibility,
    ...(payload.visibility === 2 && payload.client_id ? { client_id: payload.client_id } : {}),
    question: payload.question,
    answer: payload.answer,
  })
}

export function updateKbDocument(
  id: number,
  payload: Partial<Pick<KbDocumentItem, 'title' | 'category' | 'visibility' | 'client_id'>>,
) {
  return request.put<KbDocumentItem>(`/kb/documents/${id}`, payload)
}

/** 问答：命中才调模型；429 = 额度或并发，500 = provider 失败。 */
export function askKb(question: string, clientId?: number | null, limit = 5) {
  return request.post<KbQueryResult>('/kb/query', {
    question,
    ...(clientId ? { client_id: clientId } : {}),
    limit,
  })
}
