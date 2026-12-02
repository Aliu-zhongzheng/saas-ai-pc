import type { UploadItem } from '../api/types'

export interface UploadHint {
  type: 'success' | 'warning' | 'danger' | 'primary'
  text: string
}

export function resolveUploadHint(item: UploadItem): UploadHint {
  switch (item.status) {
    case 'created':
      return { type: 'success', text: '已上传，解析已排队' }
    case 'duplicate':
      return { type: 'primary', text: '该票据已存在，未重复入库' }
    case 'restored':
      return { type: 'warning', text: '已恢复此前删除的单据，将重新解析' }
    case 'failed':
      return { type: 'danger', text: item.message || '上传失败' }
    case 'skipped_quota':
      // 两种 code 必须分开 —— 10005 可立即重试，20002 tomorrow
      if (item.code === 10005) {
        return { type: 'warning', text: '排队已满，文件已保存，可稍后手动重新解析' }
      }
      if (item.code === 20002) {
        return { type: 'warning', text: '今日 AI 额度已用完，文件已保存，明日自动恢复' }
      }
      return { type: 'warning', text: '文件已保存，解析未触发' }
    default: {
      const _exhaustive: never = item.status
      return { type: 'danger', text: `未知状态：${String(_exhaustive)}` }
    }
  }
}
