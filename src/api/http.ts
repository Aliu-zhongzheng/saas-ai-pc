// Centralized HTTP client with interceptors.
// Business-layer code should only import `request` from here, never raw axios.

import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { getErrorMessage } from './errorMessages'

export interface ApiError {
  code: number
  message: string
  request_id?: string
}

const HTTP_UNAUTHENTICATED = 10002
const HTTP_401 = 401

// ---------------------------------------------------------------------------
// device_id management — must be stable across sessions
// ---------------------------------------------------------------------------
const DEVICE_ID_KEY = 'pc_device_id'

function generateDeviceId(): string {
  // crypto.randomUUID is ONLY available in secure contexts (https or localhost)
  // On http://192.168.x.x it is undefined — we MUST fall back.
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  // Hand-rolled UUID v4 fallback
  const hex = '0123456789abcdef'
  const rnd = () => (Math.random() * 0xffffffff) | 0
  const pad = (n: number, len = 8) => n.toString(16).padStart(len, '0')
  return (
    pad(rnd(), 8) +
    '-' +
    pad((rnd() & 0xffff) | 0x4000, 4) +
    '-' +
    pad(((rnd() & 0x3fff) | 0x8000), 4) +
    '-' +
    pad(rnd() & 0xffff, 4) +
    '-' +
    pad(rnd(), 8) +
    pad(rnd() & 0xffff, 4)
  )
}

export function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY)
  if (!id) {
    id = generateDeviceId()
    localStorage.setItem(DEVICE_ID_KEY, id)
  }
  return id
}

export const DEVICE_TYPE = 'pc'
export const DEVICE_NAME = 'PC 工作台'

// ---------------------------------------------------------------------------
// axios instance
// ---------------------------------------------------------------------------
const service: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 60000,
})

// Request interceptor: attach Bearer token
service.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('pc_token')
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`)
    }
    return config
  },
  (err) => Promise.reject(err),
)

// Response interceptor — handles BOTH success and failure branches
service.interceptors.response.use(
  // 2xx branch
  (response: AxiosResponse) => {
    const envelope = response.data
    if (envelope && typeof envelope === 'object' && 'code' in envelope) {
      if (envelope.code !== 0) {
        // Business error
        const msg = getErrorMessage(envelope.code, envelope.message)
        const err: ApiError = {
          code: envelope.code,
          message: msg,
          request_id: envelope.request_id,
        }
        return Promise.reject(err)
      }
      // Success — unwrap to data
      return envelope.data
    }
    // Non-envelope response (e.g. direct blob) — pass through
    return response
  },
  // non-2xx branch (network error, CORS, 4xx/5xx without envelope)
  (err: AxiosError) => {
    const resp = err.response
    if (resp && typeof resp.data === 'object' && resp.data !== null && 'code' in (resp.data as object)) {
      // Backend returned an error envelope with non-2xx status
      const d = resp.data as { code: number; message: string; request_id?: string }
      const msg = getErrorMessage(d.code, d.message)

      // Unauthenticated — clear token & bounce to login
      if (d.code === HTTP_UNAUTHENTICATED || resp.status === HTTP_401) {
        clearTokenAndRedirect()
      }
      const apiErr: ApiError = {
        code: d.code,
        message: msg,
        request_id: d.request_id,
      }
      return Promise.reject(apiErr)
    }
    // No envelope — network/CORS/timeout
    const apiErr: ApiError = {
      code: -1,
      message: '网络异常，请检查后端是否启动',
    }
    return Promise.reject(apiErr)
  },
)

function clearTokenAndRedirect() {
  localStorage.removeItem('pc_token')
  // Import lazily to avoid circular dep with router
  const current = window.location.pathname
  if (current !== '/login' && current !== '/register') {
    // Preserve current path so router can bounce user back after re-login.
    window.location.href = '/login?redirect=' + encodeURIComponent(current)
  }
}

// ---------------------------------------------------------------------------
// Public request helpers — return unwrapped `data` directly
// ---------------------------------------------------------------------------
export const request = {
  get<T = unknown>(url: string, params?: unknown): Promise<T> {
    return service.get(url, { params }) as unknown as Promise<T>
  },
  post<T = unknown>(url: string, body?: unknown): Promise<T> {
    return service.post(url, body) as unknown as Promise<T>
  },
  put<T = unknown>(url: string, body?: unknown): Promise<T> {
    return service.put(url, body) as unknown as Promise<T>
  },
  delete<T = unknown>(url: string): Promise<T> {
    return service.delete(url) as unknown as Promise<T>
  },

  // Blob helper — for documents/{id}/file and exports. Unused in v1 scaffolding.
  getBlob(url: string): Promise<Blob> {
    return service
      .get(url, { responseType: 'blob' })
      .then((resp: AxiosResponse) => resp.data as Blob)
  },

  // POST blob — for Excel export. Handles content-disposition parsing + error envelope in blob.
  postBlob(url: string, body?: unknown): Promise<{ blob: Blob; filename: string }> {
    return service.post(url, body, { responseType: 'blob' })
      .then((resp: AxiosResponse) => {
        const cd = String(resp.headers['content-disposition'] ?? '')
        const m = /filename\*=UTF-8''([^;]+)/.exec(cd) || /filename="?([^";]+)"?/.exec(cd)
        let filename = 'export.xlsx'
        if (m?.[1]) { try { filename = decodeURIComponent(m[1]) } catch { filename = m[1] } }
        return { blob: resp.data as Blob, filename }
      })
      .catch(async (e: any) => {
        // blob 模式下错误体也是 Blob，必须转文本才能读到后端 message
        if (e?.response?.data instanceof Blob) {
          try {
            const t = await e.response.data.text()
            const j = JSON.parse(t)
            if (j?.message) e.message = j.message
          } catch { /* keep original */ }
        }
        throw e
      })
  },
}
