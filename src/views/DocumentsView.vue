<template>
  <div class="documents-view">
    <!-- 筛选卡片 -->
    <el-card shadow="never" class="filter-card">
      <el-form :inline="true" :model="queryForm" class="filter-form">
        <el-form-item label="客户">
          <el-select
            v-model="queryForm.client_id"
            clearable
            filterable
            :loading="clientsLoading"
            :disabled="clientsLoading"
            placeholder="全部客户"
            style="width: 200px"
          >
            <el-option
              v-for="c in clientOptions"
              :key="c.id"
              :label="c.name"
              :value="c.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="期间">
          <el-date-picker
            v-model="queryForm.period"
            type="month"
            value-format="YYYY-MM"
            clearable
            placeholder="选择月份"
            style="width: 160px"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="queryForm.status" clearable placeholder="全部状态" style="width: 140px">
            <el-option
              v-for="(label, val) in STATUS_LABELS"
              :key="val"
              :label="label"
              :value="Number(val)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="queryForm.doc_type" clearable placeholder="全部类型" style="width: 140px">
            <el-option
              v-for="(label, val) in DOC_TYPE_LABELS"
              :key="val"
              :label="label"
              :value="val"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="queryForm.keyword"
            placeholder="文件名 / 发票号"
            clearable
            style="width: 200px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="listLoading" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 工具栏 -->
    <el-card shadow="never" class="toolbar-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <el-upload
            :auto-upload="false"
            multiple
            :show-file-list="false"
            :limit="4"
            :on-change="handleFileChange"
            :on-exceed="() => ElMessage.warning('单次最多上传 4 个文件，请分批提交')"
            accept=".jpg,.jpeg,.png,.pdf,.ofd,.xml"
          >
            <el-button type="primary" plain :disabled="uploading">
              <el-icon><UploadFilled /></el-icon> 选择文件
            </el-button>
          </el-upload>
          <span v-if="pendingFiles.length > 0" class="pending-tip">
            已选 {{ pendingFiles.length }} 个文件
          </span>
          <span class="upload-hint">
            一张图片只放一张发票；定额发票（大写金额）只能识别票号与开票方，金额需人工补录
          </span>
          <el-button
            type="primary"
            :disabled="pendingFiles.length === 0"
            :loading="uploading"
            @click="handleStartUpload"
          >
            开始上传
          </el-button>
          <el-button
            type="success"
            plain
            :disabled="selection.length === 0 || selection.length > 50"
            :loading="parsing"
            @click="handleBatchParse"
          >
            批量解析{{ selection.length > 0 ? ` (${selection.length})` : '' }}
          </el-button>
        </div>
        <div class="toolbar-right">
          <el-button v-if="canExport" :loading="exporting" @click="exportDialog = true">导出</el-button>
          <el-button :loading="listLoading" @click="loadList">刷新</el-button>
        </div>
      </div>
    </el-card>

    <!-- 表格 -->
    <el-card shadow="never" class="table-card">
      <div class="table-scroll-wrap">
        <el-table
          :data="items"
          v-loading="listLoading"
          row-key="id"
          @selection-change="handleSelectionChange"
          @row-click="openDetail"
          empty-text="暂无数据"
          style="width: 100%"
          :style="{ minWidth: wide ? '1360px' : '1080px' }"
        >
        <el-table-column type="selection" width="48" />
        <el-table-column label="文件名" min-width="220">
          <template #default="{ row }">
            <div class="file-cell">
              <span class="file-name">{{ row.file_name }}</span>
              <span
                v-if="row.file_ext && !String(row.file_name ?? '').toLowerCase().endsWith('.' + String(row.file_ext).toLowerCase())"
                class="file-ext"
              >.{{ row.file_ext }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="client_name" label="客户" min-width="140">
          <template #default="{ row }">
            {{ row.client_name ?? '-' }}
          </template>
        </el-table-column>
        <el-table-column label="类型" width="110">
          <template #default="{ row }">
            {{ DOC_TYPE_LABELS[row.doc_type] ?? row.doc_type }}
          </template>
        </el-table-column>
        <el-table-column prop="period" label="期间" width="100" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag :type="STATUS_TAG_TYPE[row.status]" effect="light">
              {{ STATUS_LABELS[row.status] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="风险" width="100">
          <template #default="{ row }">
            <el-tag v-if="row.risk_level > 0" :type="RISK_TAG_TYPE[row.risk_level]" effect="light">
              {{ RISK_LABELS[row.risk_level] }}<span v-if="row.risk_flag_count > 1"> · {{ row.risk_flag_count }}</span>
            </el-tag>
            <el-tag v-else-if="row.missing_fields && row.missing_fields.length" type="info" effect="plain">
              待补录
            </el-tag>
            <el-tag v-else-if="row.risk_flag_count > 0" type="info" effect="plain">待复核</el-tag>
            <span v-else class="muted">无</span>
          </template>
        </el-table-column>
        <el-table-column label="发票号" min-width="140">
          <template #default="{ row }">
            {{ row.invoice_no ?? '-' }}
          </template>
        </el-table-column>
        <el-table-column v-if="wide" label="大小" width="100">
          <template #default="{ row }">
            {{ formatFileSize(row.file_size) }}
          </template>
        </el-table-column>
        <el-table-column v-if="wide" label="上传时间" width="160">
          <template #default="{ row }">
            {{ formatDateTime(row.created_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" :fixed="wide ? 'right' : false">
          <template #default="{ row }">
            <el-button
              type="primary"
              link
              size="small"
              :loading="parsingOne === row.id"
              @click="handleParseOne(row)"
            >
              重新解析
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      </div>

      <!-- 分页 -->
      <div class="pagination-bar">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.per_page"
          :total="pagination.total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          background
          @current-change="loadList"
          @size-change="handleSizeChange"
        />
      </div>
    </el-card>

    <!-- 上传结果对话框 -->
    <el-dialog
      v-model="uploadDialogVisible"
      title="上传结果"
      width="720px"
      :close-on-click-modal="false"
    >
      <template v-if="uploadSummary">
        <div class="upload-summary" v-if="hasAnySummary">
          <span v-if="uploadSummary.created">
            <el-tag type="success" effect="light">成功 {{ uploadSummary.created }}</el-tag>
          </span>
          <span v-if="uploadSummary.duplicate">
            <el-tag type="primary" effect="light">重复 {{ uploadSummary.duplicate }}</el-tag>
          </span>
          <span v-if="uploadSummary.restored">
            <el-tag type="warning" effect="light">恢复 {{ uploadSummary.restored }}</el-tag>
          </span>
          <span v-if="uploadSummary.failed">
            <el-tag type="danger" effect="light">失败 {{ uploadSummary.failed }}</el-tag>
          </span>
          <span v-if="uploadSummary.skipped_quota">
            <el-tag type="warning" effect="light">跳过 {{ uploadSummary.skipped_quota }}</el-tag>
          </span>
        </div>

        <el-table :data="uploadSummary.items" max-height="360">
          <el-table-column prop="file_name" label="文件名" min-width="200" />
          <el-table-column label="状态" width="120">
            <template #default="{ row }">
              <el-tag :type="hintTagType(row.status)" effect="light">
                {{ uploadStatusText(row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="说明" min-width="260">
            <template #default="{ row }">
              <span :class="['hint-text', `hint-${hintForUploadRow(row).type}`]">
                {{ hintForUploadRow(row).text }}
              </span>
            </template>
          </el-table-column>
        </el-table>
      </template>
      <template #footer>
        <el-button @click="uploadDialogVisible = false">关闭</el-button>
        <el-button type="primary" @click="handleUploadDialogRefresh">刷新列表</el-button>
      </template>
    </el-dialog>

    <!-- 单据详情抽屉 -->
    <DocumentDetailDrawer
      v-model="detailVisible"
      :document-id="detailId"
      @reviewed="loadList"
    />

    <!-- 导出对话框 -->
    <el-dialog v-model="exportDialog" title="导出 Excel" width="440px" top="8vh" append-to-body>
      <el-radio-group v-model="exportMode">
        <el-radio value="filter">按当前筛选（共 {{ pagination.total }} 条）</el-radio>
        <el-radio value="selection" :disabled="selection.length === 0">
          仅导出已选（{{ selection.length }} 条）
        </el-radio>
      </el-radio-group>
      <div class="export-tip">单次上限：筛选 50000 行、勾选 5000 条，超限请按期段或客户拆分。</div>
      <div v-if="exportMode === 'selection' && selection.length === 0" class="export-hint">
        请先在列表中勾选单据
      </div>
      <template #footer>
        <el-button @click="exportDialog = false">取消</el-button>
        <el-button type="primary" :loading="exporting"
          :disabled="exportMode === 'selection' && selection.length === 0"
          @click="doExport">开始导出</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { UploadFilled } from '@element-plus/icons-vue'
import { listClients, type ClientBrief } from '../api/clients'
import {
  exportDocuments,
  listDocuments,
  parseDocuments,
  parseOne,
  uploadDocuments,
  type DocumentQuery,
} from '../api/documents'
import type { DocumentItem, ExportPayload, UploadItemStatus, UploadSummary } from '../api/types'
import { resolveUploadHint } from '../utils/uploadHint'
import { errorText } from '../utils/errorText'
import type { UploadFile } from 'element-plus'
import DocumentDetailDrawer from '../components/DocumentDetailDrawer.vue'
import { canForRole } from '../constants/permissions'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const canExport = computed(() => canForRole(auth.role ?? 'viewer', 'export.run'))

// el-table slot 传入的 row 是 DefaultRow，构造 UploadItem 给 resolveUploadHint 保持穷举断言有效。
function hintForUploadRow(row: SlotRow) {
  return resolveUploadHint({
    index: Number(row.index ?? 0),
    file_name: String(row.file_name ?? ''),
    status: (row.status ?? '') as UploadItemStatus,
    document_id: (row.document_id as number | null) ?? null,
    code: Number(row.code ?? 0),
    message: (row.message as string | null) ?? null,
  })
}

// ---------------------------------------------------------------------------
// 常量映射
// ---------------------------------------------------------------------------

const DOC_TYPE_LABELS: Record<string, string> = {
  invoice: '发票',
  bank_receipt: '银行回单',
  expense: '费用单',
  voucher: '凭证',
  other: '其他',
}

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

const RISK_LABELS: Record<number, string> = {
  1: '低',
  2: '中',
  3: '高',
}

const RISK_TAG_TYPE: Record<number, 'info' | 'warning' | 'danger'> = {
  1: 'info',
  2: 'warning',
  3: 'danger',
}

const PARSE_ERROR_MAP: Record<number, string> = {
  20002: '今日 AI 额度已用完',
  10005: '排队已满',
  40010: '该格式不支持解析',
}

const UPLOAD_STATUS_TEXT: Record<UploadItemStatus, string> = {
  created: '已上传',
  duplicate: '已存在',
  restored: '已恢复',
  failed: '失败',
  skipped_quota: '配额跳过',
}

function uploadStatusText(status: unknown): string {
  return UPLOAD_STATUS_TEXT[status as UploadItemStatus] ?? String(status ?? '')
}

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
}

function formatDateTime(iso: string): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n: number) => n.toString().padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}`
  )
}

function hintTagType(status: unknown): 'success' | 'primary' | 'warning' | 'danger' {
  const map: Record<string, 'success' | 'primary' | 'warning' | 'danger'> = {
    created: 'success',
    duplicate: 'primary',
    restored: 'warning',
    failed: 'danger',
    skipped_quota: 'warning',
  }
  return map[String(status)] ?? 'primary'
}

// ---------------------------------------------------------------------------
// 客户下拉
// ---------------------------------------------------------------------------

const clientOptions = ref<ClientBrief[]>([])
const clientsLoading = ref(false)

async function loadClients() {
  clientsLoading.value = true
  try {
    const res = await listClients(200)
    clientOptions.value = res.items ?? []
  } catch (err: unknown) {
    const msg = errorText(err, '加载客户失败')
    ElMessage.error(msg)
  } finally {
    clientsLoading.value = false
  }
}

// ---------------------------------------------------------------------------
// 筛选 & 列表
// ---------------------------------------------------------------------------

const listLoading = ref(false)
const items = ref<DocumentItem[]>([])
const pagination = reactive({ page: 1, per_page: 20, total: 0 })

const queryForm = reactive<DocumentQuery>({
  client_id: undefined,
  period: undefined,
  status: undefined,
  doc_type: undefined,
  keyword: undefined,
  page: 1,
  per_page: 20,
})

async function loadList() {
  listLoading.value = true
  try {
    queryForm.page = pagination.page
    queryForm.per_page = pagination.per_page
    const res = await listDocuments(queryForm)
    items.value = res.items ?? []
    pagination.total = res.total ?? 0
  } catch (err: unknown) {
    const msg = errorText(err, '加载列表失败')
    ElMessage.error(msg)
  } finally {
    listLoading.value = false
  }
}

function handleSearch() {
  pagination.page = 1
  loadList()
}

function handleReset() {
  queryForm.client_id = undefined
  queryForm.period = undefined
  queryForm.status = undefined
  queryForm.doc_type = undefined
  queryForm.keyword = undefined
  pagination.page = 1
  loadList()
}

function handleSizeChange(size: number) {
  pagination.per_page = size
  pagination.page = 1
  loadList()
}

// ---------------------------------------------------------------------------
// 多选
// ---------------------------------------------------------------------------

const selection = ref<DocumentItem[]>([])
function handleSelectionChange(rows: DocumentItem[]) {
  selection.value = rows
}

// ---------------------------------------------------------------------------
// 上传
// ---------------------------------------------------------------------------

const pendingFiles = ref<File[]>([])
const uploading = ref(false)

// el-table slot 传入的 row 是 DefaultRow (Record<PropertyKey, any>)，
// Element Plus 泛型推断在模板侧不穿透，函数参数接受宽类型，内部按约定字段取值。
type SlotRow = Record<PropertyKey, unknown>

function handleFileChange(file: UploadFile) {
  if (!file.raw) return
  pendingFiles.value.push(file.raw as File)
}

async function handleStartUpload() {
  if (!queryForm.client_id) {
    ElMessage.warning('请先选择客户')
    return
  }
  if (!queryForm.period) {
    ElMessage.warning('请选择账期')
    return
  }
  if (pendingFiles.value.length === 0) {
    ElMessage.warning('请先选择文件')
    return
  }
  if (pendingFiles.value.length > 4) {
    ElMessage.warning('单次最多上传 4 个文件，请分批提交')
    return
  }

  const form = new FormData()
  for (const f of pendingFiles.value) {
    form.append('files[]', f)
  }
  form.append('client_id', String(queryForm.client_id))
  form.append('period', queryForm.period)
  if (queryForm.doc_type) form.append('doc_type', queryForm.doc_type)
  form.append('source', 'pc')

  uploading.value = true
  try {
    const summary = await uploadDocuments(form)
    pendingFiles.value = []
    openUploadDialog(summary)
  } catch (err: unknown) {
    const msg = errorText(err, '上传失败')
    ElMessage.error(msg)
  } finally {
    uploading.value = false
  }
}

// ---------------------------------------------------------------------------
// 上传结果对话框
// ---------------------------------------------------------------------------

const uploadDialogVisible = ref(false)
const uploadSummary = ref<UploadSummary | null>(null)

const hasAnySummary = computed(() => {
  const s = uploadSummary.value
  if (!s) return false
  return (
    s.created > 0 ||
    s.duplicate > 0 ||
    s.restored > 0 ||
    s.failed > 0 ||
    s.skipped_quota > 0
  )
})

function openUploadDialog(summary: UploadSummary) {
  uploadSummary.value = summary
  uploadDialogVisible.value = true
}

function handleUploadDialogRefresh() {
  uploadDialogVisible.value = false
  pagination.page = 1
  loadList()
}

// ---------------------------------------------------------------------------
// 批量解析
// ---------------------------------------------------------------------------

const parsing = ref(false)

async function handleBatchParse() {
  const ids = selection.value.map((r) => r.id)
  if (ids.length === 0) return
  if (ids.length > 50) {
    ElMessage.warning('单次最多解析 50 条')
    return
  }

  parsing.value = true
  try {
    const res = await parseDocuments(ids)
    const messages: string[] = []
    messages.push(`成功 ${res.ok_count} 条`)
    if (res.skip_count > 0) messages.push(`跳过 ${res.skip_count} 条`)

    // 逐条收集未覆盖的 error_code
    const errorDetails: string[] = []
    for (const r of res.results) {
      if (r.error_code != null) {
        const text =
          PARSE_ERROR_MAP[r.error_code] ??
          `解析失败 (code ${r.error_code})`
        errorDetails.push(`#${r.document_id}: ${text}`)
      }
    }
    if (errorDetails.length > 0) {
      messages.push(errorDetails.slice(0, 5).join('；'))
      if (errorDetails.length > 5) {
        messages.push(`... 另有 ${errorDetails.length - 5} 条`)
      }
    }

    ElMessage({
      message: messages.join('，'),
      type: res.ok_count > 0 ? 'success' : 'warning',
      duration: 4000,
    })

    // 清空选中，刷新列表
    selection.value = []
    loadList()
  } catch (err: unknown) {
    const msg = errorText(err, '批量解析失败')
    ElMessage.error(msg)
  } finally {
    parsing.value = false
  }
}

// ---------------------------------------------------------------------------
// 单条重新解析
// ---------------------------------------------------------------------------

const parsingOne = ref<number | null>(null)

async function handleParseOne(row: SlotRow) {
  const id = Number(row.id)
  parsingOne.value = id
  try {
    await parseOne(id)
    ElMessage.success('已提交解析')
    loadList()
  } catch (err: unknown) {
    const msg = errorText(err, '解析失败')
    ElMessage.error(msg)
  } finally {
    parsingOne.value = null
  }
}

// ---------------------------------------------------------------------------
// 单据详情抽屉
// ---------------------------------------------------------------------------

const detailVisible = ref(false)
const detailId = ref<number | null>(null)

function openDetail(row: DocumentItem) {
  detailId.value = row.id
  detailVisible.value = true
}

// ---------------------------------------------------------------------------
// Excel 导出
// ---------------------------------------------------------------------------

const exportDialog = ref(false)
const exportMode = ref<'filter' | 'selection'>('filter')
const exporting = ref(false)

async function doExport() {
  exporting.value = true
  try {
    if (exportMode.value === 'selection') {
      if (selection.value.length === 0) {
        ElMessage.warning('请先勾选要导出的单据')
        return
      }
    } else {
      const probe = await listDocuments({
        client_id: queryForm.client_id,
        period: queryForm.period,
        status: queryForm.status,
        doc_type: queryForm.doc_type,
        keyword: queryForm.keyword,
        page: 1,
        per_page: 1,
      })
      if ((probe.total ?? 0) === 0) {
        ElMessage.warning('当前筛选条件下没有可导出的单据')
        return
      }
    }
    const p: ExportPayload = exportMode.value === 'selection'
      ? { mode: 'selection', document_ids: selection.value.map((r) => r.id) }
      : { mode: 'filter', client_id: queryForm.client_id, period: queryForm.period,
          status: queryForm.status, doc_type: queryForm.doc_type, keyword: queryForm.keyword }
    const { blob, filename } = await exportDocuments(p)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
    exportDialog.value = false
    ElMessage.success('导出完成，已开始下载')
  } catch (e: any) {
    ElMessage.error(e?.message || '导出失败')
  } finally {
    exporting.value = false
  }
}

// ---------------------------------------------------------------------------
// Init + narrow-screen adaptive layout
// ---------------------------------------------------------------------------

// 窄屏判定：< 1280px 视为窄屏，此时让操作列失去 fixed 随表滚动，
// 同时隐藏信息密度最低的两列，避免固定列浮盖正文。
const wide = ref(true)

function applyWide(mq: MediaQueryList | MediaQueryListEvent) {
  wide.value = mq.matches
}

let mediaQueryList: MediaQueryList | null = null

onMounted(() => {
  mediaQueryList = window.matchMedia('(min-width: 1280px)')
  applyWide(mediaQueryList)
  // 兼容老浏览器：有 addEventListener 就用它，否则 fallback 到 addListener
  if (typeof mediaQueryList.addEventListener === 'function') {
    mediaQueryList.addEventListener('change', applyWide)
  } else if (typeof mediaQueryList.addListener === 'function') {
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    mediaQueryList.addListener(applyWide)
  }
  loadClients()
  loadList()
})

onBeforeUnmount(() => {
  if (!mediaQueryList) return
  if (typeof mediaQueryList.removeEventListener === 'function') {
    mediaQueryList.removeEventListener('change', applyWide)
  } else if (typeof mediaQueryList.removeListener === 'function') {
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    mediaQueryList.removeListener(applyWide)
  }
})
</script>

<style scoped>
.documents-view {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-card,
.toolbar-card,
.table-card {
  border-radius: 8px;
}

.filter-form {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 0;
}

.filter-form .el-form-item {
  margin-right: 12px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.pending-tip {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.upload-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  max-width: 360px;
  line-height: 1.4;
}

.file-cell {
  display: flex;
  align-items: baseline;
  gap: 4px;
  min-width: 0;
}

.file-name {
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-ext {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.muted {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.table-scroll-wrap {
  overflow-x: auto;
}

.pagination-bar {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}

.upload-summary {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.hint-text {
  font-size: 13px;
}

.hint-success {
  color: var(--el-color-success);
}

.hint-primary {
  color: var(--el-color-primary);
}

.hint-warning {
  color: var(--el-color-warning);
}

.hint-danger {
  color: var(--el-color-danger);
}

.export-tip {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}

.export-hint {
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  line-height: 1.5;
}
</style>
