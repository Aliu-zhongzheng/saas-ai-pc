// Error code -> Chinese message mapping.
// Unmapped codes fall back to backend's `message` field.

export const ERROR_MESSAGES: Record<number, string> = {
  10001: '参数不合法',
  10002: '登录已失效，请重新登录',
  10003: '无权限执行该操作',
  10004: '资源不存在',
  10005: '请求过于频繁，请稍后再试',
  10007: '账号已停用',
  10008: '手机号或密码错误',
  10009: '文件过大',
  20001: '企业已停用',
  20002: '用量已超限',
  20003: '无权访问该企业',
  20004: '成员不存在',
  20005: '成员数超限',
  20009: '角色不合法',
  20010: '订阅已到期，当前为只读模式（数据可查询与导出）',
  40001: '文件格式不支持',
  40003: '该票据已存在',
  40010: '解析格式不支持',
}

export function getErrorMessage(code: number, fallback?: string): string {
  return ERROR_MESSAGES[code] ?? fallback ?? `未知错误 (${code})`
}
