<template>
  <el-drawer
    :model-value="modelValue"
    size="min(1180px, 72%)"
    :title="currentFile?.file_name ?? '单据详情'"
    @close="handleClose"
  >
    <!-- 状态徽标 + 免责声明 -->
    <template #header>
      <div class="drawer-header">
        <span class="drawer-title">{{ currentFile?.file_name ?? '单据详情' }}</span>
        <el-tag v-if="current" :type="STATUS_TAG_TYPE[current.status]" effect="light" size="small">
          {{ STATUS_LABELS[current.status] }}
        </el-tag>
      </div>
      <div class="drawer-disclaimer">{{ AI_DISCLAIMER }}</div>
    </template>

    <div v-loading="loading" class="drawer-body">
      <el-row :gutter="16">
        <!-- 左栏：原件预览 -->
        <el-col :xs="24" :md="12">
          <div class="panel-title">原件预览</div>
          <div class="preview-area" v-loading="fileLoading">
            <!-- 图片 -->
            <img
              v-if="isImage && blobUrl"
              :src="blobUrl"
              class="preview-image"
              :alt="currentFile?.file_name ?? ''"
            />
            <!-- PDF iframe 真预览 -->
            <iframe
              v-else-if="isPdf && blobUrl"
              :src="blobUrl"
              class="preview-pdf"
              title="PDF 预览"
            />
            <!-- PDF 加载中占位 -->
            <div v-else-if="isPdf" class="preview-placeholder">
              <el-icon :size="48" color="#909399"><Document /></el-icon>
              <div class="placeholder-text">PDF 文件加载中…</div>
            </div>
            <!-- XML 结构化提示 -->
            <div v-else-if="isXml" class="preview-placeholder">
              <el-icon :size="48" color="#909399"><Document /></el-icon>
              <div class="placeholder-title">电子发票 XML（结构化数据，无版式原件）</div>
              <div class="placeholder-text">该文件只含字段与签名，不含票面版式。请以下方「解析结果」为准核对；如需查看原始票面，请向客户索取 OFD 或 PDF 版式文件。</div>
              <el-button type="primary" size="small" :disabled="!blobUrl" @click="handleDownload">
                下载文件
              </el-button>
            </div>
            <!-- OFD 提示 -->
            <div v-else-if="isOfd" class="preview-placeholder">
              <el-icon :size="48" color="#909399"><Document /></el-icon>
              <div class="placeholder-title">OFD 版式文档</div>
              <div class="placeholder-text">当前版本不支持在线预览，请下载后用 OFD 阅读器打开。</div>
              <el-button type="primary" size="small" :disabled="!blobUrl" @click="handleDownload">
                下载文件
              </el-button>
            </div>
            <!-- 其他格式兜底 -->
            <div v-else class="preview-placeholder">
              <el-icon :size="48" color="#909399"><Document /></el-icon>
              <div class="placeholder-text">当前版本不支持在线预览</div>
              <el-button type="primary" size="small" :disabled="!blobUrl" @click="handleDownload">
                下载文件
              </el-button>
            </div>
          </div>
        </el-col>

        <!-- 右栏：解析结果 + 勾稽 + 风险 + 时间线 -->
        <el-col :xs="24" :md="12">
          <!-- 解析结果 -->
          <div class="panel-title">解析结果</div>
          <el-descriptions :column="1" label-width="104px" border size="small">
            <el-descriptions-item label="发票号码">
              <span class="mono-break">{{ displayInvoiceNo }}</span>
              <el-alert
                v-if="parse?.invoice_no_canonical === false"
                type="warning"
                :closable="false"
                show-icon
                title="票号非标准 20 位，可能识别丢位或非标准票据，请人工核对"
                class="invoice-warning"
              />
            </el-descriptions-item>
            <el-descriptions-item label="开票日期">{{ fmtDate(parse?.invoice_date) }}</el-descriptions-item>
            <el-descriptions-item label="金额（不含税）">
              <span>{{ fmtAmount(parse?.amount) }}</span>
              <el-alert
                v-if="amountMissing"
                type="warning"
                :closable="false"
                show-icon
                title="金额未识别，需人工补录后入账（定额发票票面为大写金额，OCR 读不出数字金额）"
                class="invoice-warning"
              />
            </el-descriptions-item>
            <el-descriptions-item label="税额">{{ fmtAmount(parse?.tax_amount) }}</el-descriptions-item>
            <el-descriptions-item label="税率">{{ fmtTaxRate(parse?.tax_rate) }}</el-descriptions-item>
            <el-descriptions-item label="对方单位">{{ nvl(parse?.counterparty) }}</el-descriptions-item>
            <el-descriptions-item label="品名">{{ nvl(parse?.item_name) }}</el-descriptions-item>
            <el-descriptions-item label="置信度">{{ fmtConfidence(parse?.ocr_confidence) }}</el-descriptions-item>
            <el-descriptions-item label="解析来源">{{ nvl(parse?.source) }}</el-descriptions-item>
          </el-descriptions>

          <!-- 解析结论（失败态专属提示区，按 error_code 分支） -->
          <el-alert
            v-if="current?.status === 4 && parseErrorCode !== null"
            :type="CONCLUSION_ALERT_TYPE"
            :closable="false"
            show-icon
            :title="CONCLUSION_TITLE"
            :description="CONCLUSION_DESC"
            class="conclusion-alert"
          />
          <div
            v-if="current?.status === 4 && parseErrorCode !== null && parseErrorDetail"
            class="conclusion-detail"
          >{{ parseErrorDetail }}</div>

          <!-- 勾稽诊断 -->
          <div class="panel-title">勾稽诊断</div>
          <div v-if="checks.length === 0" class="empty-hint">无勾稽记录</div>
          <div v-else class="check-list">
            <el-tag
              v-for="(c, i) in checks"
              :key="i"
              :type="c.pass ? 'success' : 'danger'"
              effect="light"
              class="check-tag"
            >
              {{ c.pass ? (c.message ?? '勾稽通过') : `勾稽异常 Δ=${c.delta}` }}
            </el-tag>
          </div>

          <!-- 待补录：数据不全，不是风险 -->
          <template v-if="missingFields.length > 0">
            <div class="panel-title">待补录</div>
            <el-alert type="info" :closable="false" show-icon class="invoice-warning">
              <template #title>
                {{ missingFields.map((f) => FIELD_LABELS[f] ?? f).join('、') }}未识别，补录后即可入账
              </template>
              <template #default>
                这只影响入账，不影响这张票的风险判断。
              </template>
            </el-alert>
          </template>

          <!-- 风险标记 -->
          <div class="panel-title">风险标记</div>
          <el-alert
            v-if="flagsError"
            type="warning"
            :closable="false"
            show-icon
            title="风险标记加载失败，请刷新后重试"
          />
          <template v-else>
            <!-- 模型复核状态条：任何情况下都显示 -->
            <div class="model-risk-bar" :class="modelRiskClass">
              <el-tag :type="modelRiskTagType" size="small">{{ modelRiskText }}</el-tag>
              <span class="model-risk-detail">{{ modelRiskDetail }}</span>
            </div>

            <div v-if="!flagsLoaded" class="empty-hint">加载中…</div>
            <template v-else>
              <!-- 票据风险 -->
              <template v-if="invoiceFlags.length">
                <div class="risk-group-title">票据风险</div>
                <div v-for="f in invoiceFlags" :key="f.id" class="risk-item">
                  <div class="risk-head">
                    <el-tag :type="severityTag(f.severity)" size="small">{{ f.severity }} 级</el-tag>
                    <span class="risk-rule">{{ f.rule_name || f.rule_code }}</span>
                    <el-tag :type="FLAG_STATUS_TAG[f.status]" size="small">{{ FLAG_STATUS_TEXT[f.status] }}</el-tag>
                  </div>
                  <div class="risk-line"><span class="risk-label">命中字段</span>{{ nvl(f.matched_field) }}</div>
                  <div class="risk-line"><span class="risk-label">命中内容</span>{{ nvl(f.matched_content) }}</div>
                  <div class="risk-actions">
                    <template v-if="f.status === 1 && canReview">
                      <el-button size="small" type="primary" :loading="flagBusy === f.id"
                                 @click="handleFlagReview(f, 2)">确认风险</el-button>
                      <el-button size="small" :loading="flagBusy === f.id"
                                 @click="handleFlagReview(f, 3)">忽略</el-button>
                    </template>
                    <span v-else-if="f.status !== 1" class="risk-handled">
                      {{ formatDateTime(f.handled_at) }}<template v-if="f.remark"> · {{ f.remark }}</template>
                    </span>
                  </div>
                </div>
              </template>

              <!-- 识别质量 · 待复核 -->
              <template v-if="confidenceFlags.length">
                <div class="risk-group-title">识别质量 · 待复核</div>
                <div v-for="f in confidenceFlags" :key="f.id" class="risk-item">
                  <div class="risk-head">
                    <el-tag :type="severityTag(f.severity)" size="small">{{ f.severity }} 级</el-tag>
                    <span class="risk-rule">{{ f.rule_name || f.rule_code }}</span>
                    <el-tag :type="FLAG_STATUS_TAG[f.status]" size="small">{{ FLAG_STATUS_TEXT[f.status] }}</el-tag>
                  </div>
                  <div class="risk-line"><span class="risk-label">命中字段</span>{{ nvl(f.matched_field) }}</div>
                  <div class="risk-line"><span class="risk-label">命中内容</span>{{ nvl(f.matched_content) }}</div>
                  <div class="risk-actions">
                    <template v-if="f.status === 1 && canReview">
                      <el-button size="small" type="primary" :loading="flagBusy === f.id"
                                 @click="handleFlagReview(f, 2)">确认风险</el-button>
                      <el-button size="small" :loading="flagBusy === f.id"
                                 @click="handleFlagReview(f, 3)">忽略</el-button>
                    </template>
                    <span v-else-if="f.status !== 1" class="risk-handled">
                      {{ formatDateTime(f.handled_at) }}<template v-if="f.remark"> · {{ f.remark }}</template>
                    </span>
                  </div>
                </div>
              </template>

              <!-- 全部为空时的提示 -->
              <div v-if="!invoiceFlags.length && !confidenceFlags.length" class="empty-hint">无风险标记</div>
            </template>
          </template>

          <!-- 事件时间线 -->
          <template v-if="events.length > 0">
            <div class="panel-title">事件时间线</div>
            <el-timeline>
              <el-timeline-item
                v-for="e in events"
                :key="e.id"
                :timestamp="formatDateTime(e.created_at)"
                placement="top"
              >
                {{ e.action_label ?? e.action }}
              </el-timeline-item>
            </el-timeline>
          </template>
        </el-col>
      </el-row>
    </div>

    <!-- Footer 复核按钮 -->
    <template #footer>
      <div class="drawer-footer">
        <el-button v-if="current" @click="handleClose">关闭</el-button>
        <template v-if="current">
          <el-button
            v-if="current.status === 3"
            type="primary"
            :loading="reviewing"
            @click="handleReview"
          >
            确认复核
          </el-button>
          <el-button
            v-else-if="current.status === 5"
            disabled
          >
            已复核<span v-if="reviewedAtText"> · {{ reviewedAtText }}</span>
          </el-button>
          <el-button
            v-else-if="current.status === 4"
            type="warning"
            :loading="reparsing"
            @click="handleReparse"
          >
            重新解析
          </el-button>
          <el-button v-else disabled>解析中，请稍候</el-button>
        </template>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Document } from '@element-plus/icons-vue'
import { canForRole } from '../constants/permissions'
import { AI_DISCLAIMER } from '../constants/disclaimer'
import { useAuthStore } from '../stores/auth'
import {
  fetchDocumentFile,
  getDocumentDetail,
  listRiskFlags,
  parseOne,
  reviewDocument,
  reviewRiskFlag,
} from '../api/documents'
import type {
  DocumentItem,
  DocumentParse,
  DocumentUploadEvent,
  IntegrityCheck,
  RiskFlag,
  RiskFlagPayload,
} from '../api/types'
import { errorText } from '../utils/errorText'

const auth = useAuthStore()
const canReview = computed(() => canForRole(auth.role ?? 'viewer', 'document.review'))

// ---------------------------------------------------------------------------
// Props / Emits
// ---------------------------------------------------------------------------
const props = defineProps<{
  modelValue: boolean
  documentId: number | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void
  (e: 'reviewed'): void
}>()

// ---------------------------------------------------------------------------
// 状态映射（与 DocumentsView 保持一致）
// ---------------------------------------------------------------------------
const STATUS_LABELS: Record<number, string> = {
  1: '待解析',
  2: '解析中',
  3: '已解析',
  4: '解析失败',
  5: '已复核',
}

const STATUS_TAG_TYPE: Record<number, 'info' | 'primary' | 'success' | 'danger' | 'warning'> = {
  1: 'info',
  2: 'primary',
  3: 'success',
  4: 'danger',
  5: 'warning',
}

const FLAG_STATUS_TEXT: Record<number, string> = {
  1: '待处理',
  2: '已确认',
  3: '已忽略',
}

const FLAG_STATUS_TAG: Record<number, 'info' | 'danger' | 'primary'> = {
  1: 'info',
  2: 'danger',
  3: 'primary',
}

const MODEL_RISK_TEXT = {
  ran: '模型复核已完成',
  skipped: '模型复核未启用',
  failed: '模型复核未完成',
  unrecorded: '复核状态未记录',
  pending: '模型复核进行中',
  not_run: '未启用模型复核',
} as const

const SKIP_REASON_TEXT = {
  channel_policy: '隔离通道按策略关闭模型复核，仅有规则引擎结果',
  provider_error: '模型服务返回错误',
  provider_crash: '模型服务异常中断',
  timeout: '模型复核超时',
  channel_misconfig: 'AI 通道配置错误',
  canceled: '任务已取消',
} as const

// ---------------------------------------------------------------------------
// 内部状态
// ---------------------------------------------------------------------------
const loading = ref(false)
const fileLoading = ref(false)
const reviewing = ref(false)
const reparsing = ref(false)

const current = ref<DocumentItem | null>(null)
const parse = ref<DocumentParse | null>(null)
const events = ref<DocumentUploadEvent[]>([])
const flags = ref<RiskFlag[]>([])
const summary = ref<RiskFlagPayload['summary'] | null>(null)
const flagsLoaded = ref(false)
const flagsError = ref(false)
const flagBusy = ref<number>(0)

const blobUrl = ref<string | null>(null)

// ---------------------------------------------------------------------------
// 计算属性
// ---------------------------------------------------------------------------
const currentFile = computed(() => current.value)
const checks = computed<IntegrityCheck[]>(() => parse.value?.checks ?? [])

const missingFields = computed<string[]>(() => {
  const list = (current.value as any)?.missing_fields
  return Array.isArray(list) ? list : []
})

// ---------------------------------------------------------------------------
// 风险标记分组（category === 'confidence' 归识别质量，其余含 null 归票据风险）
// ---------------------------------------------------------------------------
const invoiceFlags = computed(() =>
  flags.value.filter((f) => f.category !== 'confidence'),
)
const confidenceFlags = computed(() =>
  flags.value.filter((f) => f.category === 'confidence'),
)

// ---------------------------------------------------------------------------
// 模型复核状态条
// ---------------------------------------------------------------------------
type ModelRiskKey = NonNullable<RiskFlagPayload['summary']>['model_risk']

const modelRisk = computed<ModelRiskKey>(() => summary.value?.model_risk ?? 'not_run')
const skipReason = computed<string | null>(() => summary.value?.skip_reason ?? null)

const modelRiskText = computed<string>(() => MODEL_RISK_TEXT[modelRisk.value])

const modelRiskDetail = computed<string>(() => {
  switch (modelRisk.value) {
    case 'ran':
      return flags.value.length === 0 ? '未发现风险标记' : `共命中 ${flags.value.length} 条`
    case 'skipped':
      return SKIP_REASON_TEXT.channel_policy
    case 'failed':
      return (skipReason.value && SKIP_REASON_TEXT[skipReason.value as keyof typeof SKIP_REASON_TEXT]) ?? '原因未记录'
    case 'unrecorded':
      return '该任务早于状态记录上线，无法判断是否复核过'
    case 'pending':
      return '任务已提交，稍后自动刷新'
    case 'not_run':
      return '该单据未触发过模型辅助复核'
  }
})

const modelRiskTagType = computed<'success' | 'info' | 'warning'>(() => {
  switch (modelRisk.value) {
    case 'ran':
      return 'success'
    case 'failed':
      return 'warning'
    default:
      return 'info'
  }
})

const modelRiskClass = computed<string>(() => {
  return `model-risk-bar model-risk-${modelRisk.value}`
})

const FIELD_LABELS: Record<string, string> = {
  amount: '金额',
  invoice_date: '开票日期',
  tax_rate: '税率',
}

// ---------------------------------------------------------------------------
// 解析结论分支 —— 按 parse.error_code 渲染不同提示
// ---------------------------------------------------------------------------
const parseErrorCode = computed<number | null>(() => parse.value?.error_code ?? null)

// error_message 截断：一行 60 字省略，作为 alert 下方灰色小字补充。
// 仅 error_code 不在已知分支（CONCLUSION_MAP）且有 error_message 时才显示，
// 命中四个已知码时一律不显示，避免与 alert 正文重复。
const parseErrorDetail = computed<string | null>(() => {
  const code = parseErrorCode.value
  if (code === null) return null
  if (CONCLUSION_MAP[code]) return null
  const msg = parse.value?.error_message
  if (!msg) return null
  return msg.length > 60 ? msg.slice(0, 60) + '…' : msg
})

interface ConclusionConfig {
  alertType: 'info' | 'warning' | 'error'
  title: string
  desc: string
}

const CONCLUSION_MAP: Record<number, ConclusionConfig> = {
  // 非发票
  50009: {
    alertType: 'info',
    title: '该文件不是中国境内增值税发票',
    desc: '这张图没有被识别为中国境内增值税发票，因此没有提取字段。若你确认它确实是发票（例如版式特殊、拍照角度偏），请点右下角「重新解析」再试一次。',
  },
  // 未识别
  50010: {
    alertType: 'warning',
    title: '未识别到票据字段',
    desc: '图片里的票据信息没有被读出来，常见原因是模糊、反光、截断或一张图里有多张票。建议换更清晰的正拍图后重新解析；急用的话可先手工录入票号与金额。',
  },
  // 输出截断
  50006: {
    alertType: 'warning',
    title: '单次识别容量不足',
    desc: '这张图的票据内容超出单次识别上限，建议裁剪到单张发票后重新上传。',
  },
  // 提供者/服务端错误
  50001: {
    alertType: 'warning',
    title: '识别服务暂时不可用',
    desc: '属于服务侧临时问题，请稍后点「重新解析」重试；连续失败可联系客服。',
  },
}

const CONCLUSION_ALERT_TYPE = computed<'info' | 'warning' | 'error'>(() => {
  const cfg = CONCLUSION_MAP[parseErrorCode.value ?? -1]
  return cfg?.alertType ?? 'warning'
})

const CONCLUSION_TITLE = computed<string>(() => {
  const cfg = CONCLUSION_MAP[parseErrorCode.value ?? -1]
  return cfg?.title ?? '解析失败'
})

const CONCLUSION_DESC = computed<string>(() => {
  const cfg = CONCLUSION_MAP[parseErrorCode.value ?? -1]
  return cfg?.desc ?? '解析未成功完成，请稍后重试。'
})

// RISK-010: 定额发票（壹佰元整 / 伍拾元整）票面只有大写金额，OCR 只能给出金额 null。
// 只要「已解析」且票号在、金额缺，就提示人工补录，避免会计误以为系统漏抓。
const amountMissing = computed(() => {
  const status = current.value?.status
  const p = parse.value
  if (!p) return false
  if (status !== 3 && status !== 5) return false
  if (!p.invoice_no) return false
  return p.amount === null || p.amount === undefined
})
const reviewedAtText = computed(() => {
  return formatDateTime(current.value?.reviewed_at)
})

const isImage = computed(() => {
  const ext = current.value?.file_ext?.toLowerCase() ?? ''
  return ['jpg', 'jpeg', 'png', 'webp', 'bmp'].includes(ext)
})

const isPdf = computed(() => {
  return (current.value?.file_ext?.toLowerCase() ?? '') === 'pdf'
})

const isXml = computed(() => {
  return (current.value?.file_ext?.toLowerCase() ?? '') === 'xml'
})

const isOfd = computed(() => {
  return (current.value?.file_ext?.toLowerCase() ?? '') === 'ofd'
})

const displayInvoiceNo = computed(() => parse.value?.invoice_no ?? '—')

// ---------------------------------------------------------------------------
// 显示辅助（强制容忍 null）
// ---------------------------------------------------------------------------
function nvl(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  return String(v)
}

function fmtAmount(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return Number(v).toFixed(2)
}

function fmtTaxRate(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  return `${v}%`
}

function fmtConfidence(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  // 后端可能返回 0~1 或 0~100，这里统一按百分比
  const pct = v <= 1 ? v * 100 : v
  return `${pct.toFixed(1)}%`
}

function truncate(s: string | null | undefined, len: number): string {
  if (!s) return '—'
  return s.length > len ? s.slice(0, len) + '…' : s
}

function fmtDate(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return String(v)
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function severityTag(severity: number): 'info' | 'warning' | 'danger' {
  if (severity === 1) return 'info'
  if (severity === 2) return 'warning'
  if (severity >= 3) return 'danger'
  return 'info'
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n: number) => n.toString().padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}`
  )
}

// ---------------------------------------------------------------------------
// Blob URL 管理
// ---------------------------------------------------------------------------
function revokeBlob() {
  if (blobUrl.value) {
    URL.revokeObjectURL(blobUrl.value)
    blobUrl.value = null
  }
}

async function loadFile(id: number) {
  revokeBlob()
  fileLoading.value = true
  try {
    const blob = await fetchDocumentFile(id)
    blobUrl.value = URL.createObjectURL(blob)
  } catch (err: unknown) {
    const msg = errorText(err, '加载原件失败')
    ElMessage.error(msg)
  } finally {
    fileLoading.value = false
  }
}

function handleDownload() {
  if (!blobUrl.value || !current.value) return
  const a = document.createElement('a')
  a.href = blobUrl.value
  a.download = current.value.file_name
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

// ---------------------------------------------------------------------------
// 数据加载
// ---------------------------------------------------------------------------
async function loadDetail(id: number) {
  loading.value = true
  flagsLoaded.value = false
  flagsError.value = false
  try {
    const detail = await getDocumentDetail(id)
    current.value = detail.document
    parse.value = detail.parse
    events.value = detail.events ?? []

    // 风险标记独立请求（不阻塞主详情展示）
    listRiskFlags(id)
      .then((r) => {
        summary.value = r.summary ?? null
        flags.value = r.flags ?? []
        flagsLoaded.value = true
      })
      .catch(() => {
        summary.value = null
        flags.value = []
        flagsError.value = true
        flagsLoaded.value = true
      })

    // 原件
    await loadFile(id)
  } catch (err: unknown) {
    const msg = errorText(err, '加载详情失败')
    ElMessage.error(msg)
  } finally {
    loading.value = false
  }
}

// ---------------------------------------------------------------------------
// watch / 生命周期
// ---------------------------------------------------------------------------
watch(
  () => [props.modelValue, props.documentId] as const,
  ([visible, id], [prevVisible]) => {
    if (visible && id !== null && id !== undefined) {
      loadDetail(id)
    }
    // visible 从 true → false 时也需要清理 blob
    if (!visible && prevVisible) {
      revokeBlob()
    }
  },
)

onBeforeUnmount(() => {
  revokeBlob()
})

// ---------------------------------------------------------------------------
// 事件处理
// ---------------------------------------------------------------------------
function handleClose() {
  revokeBlob()
  emit('update:modelValue', false)
}

async function handleReview() {
  if (!current.value) return
  reviewing.value = true
  try {
    await reviewDocument(current.value.id)
    ElMessage.success('复核成功')
    emit('reviewed')
    handleClose()
  } catch (err: unknown) {
    const msg = errorText(err, '复核失败')
    ElMessage.error(msg)
  } finally {
    reviewing.value = false
  }
}

async function handleReparse() {
  if (!current.value) return
  reparsing.value = true
  try {
    await parseOne(current.value.id)
    ElMessage.success('已重新提交解析')
    // 重新拉取详情，刷新按钮状态
    await loadDetail(current.value.id)
    emit('reviewed') // 复用 reviewed 触发父列表刷新
  } catch (err: unknown) {
    const msg = errorText(err, '重新解析失败')
    ElMessage.error(msg)
  } finally {
    reparsing.value = false
  }
}

async function handleFlagReview(f: RiskFlag, status: 2 | 3) {
  if (!current.value || flagBusy.value) return
  flagBusy.value = f.id
  try {
    const r = await reviewRiskFlag(current.value.id, f.id, status)
    if (r.reopened) {
      ElMessage.warning('单据已复核，风险处置变更后已退回待复核')
      await loadDetail(current.value.id)
    } else {
      const i = flags.value.findIndex((x) => x.id === f.id)
      if (i >= 0) flags.value[i] = { ...flags.value[i], ...r.flag }
      ElMessage.success(status === 2 ? '已确认风险' : '已忽略风险')
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '风险处理失败')
  } finally {
    flagBusy.value = 0
  }
}
</script>

<style scoped>
.drawer-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.drawer-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.drawer-disclaimer {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.4;
}

.drawer-body {
  padding: 4px 4px 0;
  height: calc(100% - 110px);
  overflow-x: hidden;
  overflow-y: auto;
}

.panel-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin: 16px 0 8px;
  padding-left: 8px;
  border-left: 3px solid var(--el-color-primary);
}

.panel-title:first-child {
  margin-top: 4px;
}

.preview-area {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  min-height: 400px;
  max-height: calc(100vh - 200px);
  overflow: auto;
  background: #fafafa;
  display: flex;
  align-items: center;
  justify-content: center;
}

.preview-image {
  max-width: 100%;
  height: auto;
  display: block;
}

.preview-pdf {
  width: 100%;
  height: calc(100vh - 260px);
  min-height: 420px;
  border: 0;
  background: #fff;
}

.preview-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 32px;
}

.placeholder-text {
  font-size: 14px;
  color: var(--el-text-color-secondary);
  text-align: center;
  line-height: 1.6;
}

.placeholder-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.empty-hint {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  padding: 8px 0;
}

.check-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.check-tag {
  font-size: 12px;
}

.invoice-warning {
  margin-top: 6px;
}

.conclusion-alert {
  margin-top: 8px;
}

.conclusion-detail {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.mono-break {
  word-break: break-all;
}

.risk-item {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  padding: 8px 10px;
  margin-bottom: 8px;
}

.risk-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.risk-rule {
  font-weight: 600;
  font-size: 13px;
}

.risk-line {
  font-size: 12px;
  color: var(--el-text-color-regular);
  line-height: 1.6;
  word-break: break-all;
}

.risk-label {
  color: var(--el-text-color-secondary);
  margin-right: 6px;
}

.risk-actions {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.risk-handled {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.model-risk-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  margin-bottom: 10px;
  font-size: 13px;
  line-height: 1.5;
}

.model-risk-bar.model-risk-ran {
  background: var(--el-color-success-light-9);
  border: 1px solid var(--el-color-success-light-5);
}

.model-risk-bar.model-risk-failed {
  background: var(--el-color-warning-light-9);
  border: 1px solid var(--el-color-warning-light-5);
}

.model-risk-bar.model-risk-skipped,
.model-risk-bar.model-risk-unrecorded,
.model-risk-bar.model-risk-pending,
.model-risk-bar.model-risk-not_run {
  background: var(--el-color-info-light-9);
  border: 1px solid var(--el-color-info-light-5);
}

.model-risk-detail {
  color: var(--el-text-color-regular);
}

.risk-group-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  padding: 6px 0 4px 8px;
  margin-bottom: 4px;
  border-left: 2px solid var(--el-border-color);
  letter-spacing: 0.5px;
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
