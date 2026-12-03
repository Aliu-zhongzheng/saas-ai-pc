import type { ApiError } from '@/api/http'

/**
 * 从 catch 到的 unknown 错误值中提取可读文案。
 *
 * 项目的 http.ts 拦截器抛出的是普通对象 {code, message, request_id}（ApiError），
 * 不是 Error 实例，因此 `err instanceof Error` 恒为 false，后端真实 message 会被丢弃。
 * 统一经此函数取值，既兼容原生 Error（axios 自身抛出、throw new Error 等），
 * 也兼容 ApiError 以及 postBlob 里给 Error 挂 .message 的混合形态。
 */
export function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as ApiError).message
    if (typeof m === 'string' && m) return m
  }
  return fallback
}
