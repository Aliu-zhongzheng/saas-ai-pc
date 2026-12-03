<template>
  <div v-if="canView" class="kb-view">
    <el-tabs v-model="activeTab" class="kb-tabs">
      <!-- ── 问答 ───────────────────────────────────────── -->
      <el-tab-pane label="知识库问答" name="ask">
        <el-card shadow="never">
          <el-form :model="askForm" label-width="72px">
            <el-form-item label="问题">
              <el-input
                v-model="askForm.question"
                type="textarea"
                :rows="4"
                maxlength="500"
                show-word-limit
                placeholder="例如：小规模纳税人增值税起征点是多少？"
                :disabled="!canQuery"
              />
            </el-form-item>
            <el-form-item label="限定客户">
              <el-select
                v-model="askForm.client_id"
                clearable
                filterable
                placeholder="不选则只在租户级知识里检索"
                style="width: 320px"
                :disabled="!canQuery"
              >
                <el-option v-for="c in clients" :key="c.id" :label="c.name" :value="c.id" />
              </el-select>
              <span class="hint">选择客户后，该客户专属的知识文档也会参与检索</span>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" :loading="asking" :disabled="!canQuery" @click="submitAsk">
                提问
              </el-button>
              <span class="hint">
                {{ canQuery ? '同步执行，通常 2–5 秒返回' : '当前角色没有问答权限（问答会消耗 Token）' }}
              </span>
            </el-form-item>
          </el-form>
        </el-card>

        <el-alert v-if="askError" type="error" :title="askError" :closable="false" show-icon class="ask-error" />

        <!-- 命中 -->
        <el-card v-if="result && result.hit" shadow="never" class="answer-card">
          <template #header>
            <div class="card-header">
              <span>回答</span>
              <span class="card-sub">
                Token 输入 {{ result.tokens.input }} / 输出 {{ result.tokens.output }} / 合计 {{ result.tokens.total }}
              </span>
            </div>
          </template>
          <div class="answer-text">{{ result.answer }}</div>

          <div class="citations">
            <div class="citations-title">引用依据（{{ result.citations.length }} 条）</div>
            <div v-for="c in result.citations" :key="c.chunk_id" class="citation-item">
              <div class="citation-head">
                <span class="citation-doc">{{ c.title }}</span>
                <span class="citation-score">相关度 {{ c.score }}</span>
              </div>
              <div class="citation-content">{{ c.content }}</div>
            </div>
          </div>

          <div class="disclaimer">{{ result.disclaimer }}</div>
        </el-card>

        <!-- 未命中 / 无引用：都不是错误，且不返回裸答案 -->
        <el-card v-else-if="result && !result.hit" shadow="never" class="answer-card">
          <el-empty
            :description="
              result.reason === 'no_match'
                ? '知识库里没有命中相关片段，本次没有调用模型，不产生费用'
                : '模型没有给出可追溯的引用，已按规则拒绝作答（不计入正式回答）'
            "
          />
          <div v-if="result.tokens.total > 0" class="card-sub center">
            已消耗 Token 合计 {{ result.tokens.total }}
          </div>
          <div class="disclaimer">{{ result.disclaimer }}</div>
        </el-card>
      </el-tab-pane>

      <!-- ── 文档管理 ───────────────────────────────────── -->
      <el-tab-pane label="文档管理" name="docs">
        <el-card shadow="never" class="filter-card">
          <el-form :inline="true" :model="query">
            <el-form-item label="分类">
              <el-select v-model="query.category" clearable placeholder="全部" style="width: 150px" @change="search">
                <el-option v-for="o in categoryOptions" :key="o.value" :label="o.label" :value="o.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="状态">
              <el-select v-model="query.status" clearable placeholder="全部" style="width: 130px" @change="search">
                <el-option v-for="o in statusOptions" :key="o.value" :label="o.label" :value="o.value" />
              </el-select>
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="query.keyword"
                placeholder="标题关键字"
                clearable
                style="width: 200px"
                @keyup.enter="search"
              />
            </el-form-item>
            <el-form-item>
              <el-button @click="search">查询</el-button>
              <el-button @click="resetQuery">重置</el-button>
              <el-button v-if="canManage" type="primary" @click="openUpload">新建知识文档</el-button>
            </el-form-item>
          </el-form>
        </el-card>

        <el-card shadow="never">
          <el-table v-loading="docsLoading" :data="docs" border stripe>
            <el-table-column prop="title" label="标题" min-width="220" show-overflow-tooltip />
            <el-table-column label="分类" width="100">
              <template #default="{ row }">{{ categoryLabel(String(row.category ?? '')) }}</template>
            </el-table-column>
            <el-table-column label="类型" width="90">
              <template #default="{ row }">{{ row.doc_type === 'file' ? '文件' : '问答对' }}</template>
            </el-table-column>
            <el-table-column label="可见范围" min-width="170">
              <template #default="{ row }">{{ visibilityText(Number(row.visibility ?? 1), (row.client_id as number | null) ?? null) }}</template>
            </el-table-column>
            <el-table-column prop="chunk_count" label="切片" width="80" align="right" />
            <el-table-column prop="token_count" label="Token" width="90" align="right" />
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="row.status === 3 ? 'success' : row.status === 4 ? 'danger' : 'info'" size="small">
                  {{ statusLabel(Number(row.status ?? 0)) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="170">
              <template #default="{ row }">{{ formatTime((row.created_at as string | null) ?? null) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="140" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="openDetail(row)">详情</el-button>
                <el-button v-if="canManage" link type="danger" @click="removeDoc(row)">删除</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="还没有知识文档，先上传 .txt / .md / .docx / .pdf，或直接录入问答对" />
            </template>
          </el-table>

          <div class="pager">
            <el-pagination
              v-model:current-page="query.page"
              :page-size="query.per_page"
              :total="docsTotal"
              layout="total, prev, pager, next"
              background
              @current-change="loadDocs"
            />
          </div>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- 新建知识文档 -->
    <el-dialog v-model="uploadVisible" title="新建知识文档" width="640px" append-to-body top="6vh">
      <el-form :model="uploadForm" label-width="88px">
        <el-form-item label="类型">
          <el-radio-group v-model="uploadForm.doc_type">
            <el-radio-button value="file">上传文件</el-radio-button>
            <el-radio-button value="qa_pair">录入问答对</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="标题" required>
          <el-input v-model="uploadForm.title" maxlength="200" show-word-limit placeholder="例如：小规模纳税人起征点问答" />
        </el-form-item>
        <el-form-item label="分类" required>
          <el-select v-model="uploadForm.category" style="width: 200px">
            <el-option v-for="o in categoryOptions" :key="o.value" :label="o.label" :value="o.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="可见范围">
          <el-radio-group v-model="uploadForm.visibility">
            <el-radio :value="1">全租户可见</el-radio>
            <el-radio :value="2">仅指定客户</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="uploadForm.visibility === 2" label="客户" required>
          <el-select v-model="uploadForm.client_id" filterable placeholder="选择客户" style="width: 320px">
            <el-option v-for="c in clients" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
        </el-form-item>

        <template v-if="uploadForm.doc_type === 'file'">
          <el-form-item label="文件" required>
            <el-upload
              :auto-upload="false"
              :limit="1"
              :show-file-list="false"
              accept=".txt,.md,.docx,.pdf"
              :on-change="onFileChange"
              :on-exceed="onFileExceed"
            >
              <el-button>选择 .txt / .md / .docx / .pdf</el-button>
            </el-upload>
            <span class="hint">{{ pickedFileName || '支持 .txt / .md / .docx / .pdf，单文件 5MB 以内；扫描件请先转成可复制的文本' }}</span>
          </el-form-item>
        </template>

        <template v-else>
          <el-form-item label="问题" required>
            <el-input v-model="uploadForm.question" type="textarea" :rows="2" maxlength="500" show-word-limit />
          </el-form-item>
          <el-form-item label="答案" required>
            <el-input v-model="uploadForm.answer" type="textarea" :rows="5" maxlength="2000" show-word-limit />
          </el-form-item>
        </template>

        <el-alert
          type="info"
          :closable="false"
          show-icon
          title="知识文档只做检索素材，系统不校验内容真实性；口径需与你实际使用的一致。"
        />
      </el-form>
      <template #footer>
        <el-button @click="uploadVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitUpload">保存</el-button>
      </template>
    </el-dialog>

    <!-- 文档详情 -->
    <el-dialog v-model="detailVisible" title="知识文档详情" width="760px" append-to-body top="6vh">
      <template v-if="detail">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="标题">{{ detail.document.title }}</el-descriptions-item>
          <el-descriptions-item label="分类">{{ categoryLabel(detail.document.category) }}</el-descriptions-item>
          <el-descriptions-item label="可见范围">{{ visibilityText(detail.document.visibility, detail.document.client_id) }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ statusLabel(detail.document.status) }}</el-descriptions-item>
          <el-descriptions-item label="切片数">
            {{ detail.total_chunks }}（此处展示前 {{ detail.chunks.length }} 条）
          </el-descriptions-item>
          <el-descriptions-item label="Token">{{ detail.document.token_count }}</el-descriptions-item>
          <el-descriptions-item label="创建时间" :span="2">{{ formatTime(detail.document.created_at) }}</el-descriptions-item>
        </el-descriptions>

        <div class="chunks">
          <div v-for="ch in detail.chunks" :key="ch.id" class="chunk-item">
            <div class="chunk-head">#{{ ch.seq }}<span class="card-sub">{{ ch.token_count }} token</span></div>
            <div class="chunk-content">{{ ch.content }}</div>
          </div>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
// 知识库页：上半是「检索 → 模型 → 引用反查」的问答，下半是知识文档的增删查。
// 三条红线在前端也要显式体现：未命中不花钱、无引用不给裸答案、每个回答都带免责声明。
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type UploadFile } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { canForRole } from '@/constants/permissions'
import {
  askKb,
  createKbDocument,
  deleteKbDocument,
  getKbDocument,
  listKbDocuments,
  type KbCategory,
  type KbCreatePayload,
  type KbDocumentDetail,
  type KbDocumentItem,
  type KbQueryResult,
  type KbStatus,
} from '@/api/kb'
import { listClients, type ClientBrief } from '@/api/clients'
import type { ApiError } from '@/api/http'

const auth = useAuthStore()
const role = computed(() => auth.role)
const canView = computed(() => !!role.value && canForRole(role.value, 'kb.view'))
const canQuery = computed(() => !!role.value && canForRole(role.value, 'kb.query'))
const canManage = computed(() => !!role.value && canForRole(role.value, 'kb.manage'))

const activeTab = ref<'ask' | 'docs'>('ask')

// ── 问答 ───────────────────────────────────────────────
const askForm = reactive<{ question: string; client_id: number | null }>({ question: '', client_id: null })
const asking = ref(false)
const askError = ref<string | null>(null)
const result = ref<KbQueryResult | null>(null)

async function submitAsk() {
  const q = askForm.question.trim()
  if (q.length < 4) {
    ElMessage.warning('问题至少 4 个字')
    return
  }
  if (q.length > 500) {
    ElMessage.warning('问题最多 500 字')
    return
  }
  asking.value = true
  askError.value = null
  try {
    result.value = await askKb(q, askForm.client_id)
  } catch (e) {
    result.value = null
    askError.value = (e as ApiError)?.message || '问答请求失败'
  } finally {
    asking.value = false
  }
}

// ── 文档列表 ────────────────────────────────────────────
const docs = ref<KbDocumentItem[]>([])
const docsTotal = ref(0)
const docsLoading = ref(false)
const query = reactive<{
  category: KbCategory | ''
  status: KbStatus | ''
  keyword: string
  page: number
  per_page: number
}>({ category: '', status: '', keyword: '', page: 1, per_page: 15 })

const categoryOptions: Array<{ label: string; value: KbCategory }> = [
  { label: '税务', value: 'tax' },
  { label: '会计', value: 'accounting' },
  { label: '工商注册', value: 'registration' },
  // 分类 qa 与「类型=问答对」不是一回事，标签必须区分，否则列表里两列都写「问答对」
  { label: '问答', value: 'qa' },
]
const statusOptions: Array<{ label: string; value: KbStatus }> = [
  { label: '已就绪', value: 3 },
  { label: '待处理', value: 1 },
  { label: '处理中', value: 2 },
  { label: '失败', value: 4 },
]

function categoryLabel(c: string): string {
  return categoryOptions.find((o) => o.value === c)?.label ?? c
}
function statusLabel(s: number): string {
  return statusOptions.find((o) => o.value === s)?.label ?? `状态 ${s}`
}
function formatTime(t: string | null): string {
  if (!t) return ''
  return t.replace('T', ' ').slice(0, 19)
}

async function loadDocs() {
  docsLoading.value = true
  try {
    const res = await listKbDocuments({
      category: query.category || undefined,
      status: query.status === '' ? undefined : query.status,
      keyword: query.keyword.trim() || undefined,
      page: query.page,
      per_page: query.per_page,
    })
    docs.value = res.items
    docsTotal.value = res.total
  } catch (e) {
    docs.value = []
    docsTotal.value = 0
    ElMessage.error((e as ApiError)?.message || '知识文档加载失败')
  } finally {
    docsLoading.value = false
  }
}

function search() {
  query.page = 1
  loadDocs()
}

function resetQuery() {
  query.category = ''
  query.status = ''
  query.keyword = ''
  search()
}

// ── 客户（仅用于「仅指定客户」与可见范围展示） ───────────
const clients = ref<ClientBrief[]>([])
async function loadClients() {
  try {
    const res = await listClients({ page: 1, per_page: 50 })
    clients.value = res.items
  } catch {
    // 客户列表只是辅助信息，拉失败不阻塞知识库主流程
    clients.value = []
  }
}

// 表格 slot 的 row 是 DefaultRow（Record<PropertyKey, unknown>），Element Plus 的
// 泛型不穿透模板，所以这里只接收已经取出来的原子值，由模板侧做一次收敛。
function visibilityText(visibility: number, clientId: number | null): string {
  if (visibility === 1) return '全租户可见'
  const name = clients.value.find((c) => c.id === clientId)?.name
  return `客户：${name ?? `#${clientId ?? '?'}`}`
}

// ── 新建文档 ────────────────────────────────────────────
const uploadVisible = ref(false)
const creating = ref(false)
const pickedFile = ref<File | null>(null)
const pickedFileName = ref('')
const uploadForm = reactive<{
  doc_type: 'file' | 'qa_pair'
  title: string
  category: KbCategory
  visibility: 1 | 2
  client_id: number | null
  question: string
  answer: string
}>({
  doc_type: 'file',
  title: '',
  category: 'tax',
  visibility: 1,
  client_id: null,
  question: '',
  answer: '',
})

function openUpload() {
  uploadForm.doc_type = 'file'
  uploadForm.title = ''
  uploadForm.category = 'tax'
  uploadForm.visibility = 1
  uploadForm.client_id = null
  uploadForm.question = ''
  uploadForm.answer = ''
  pickedFile.value = null
  pickedFileName.value = ''
  uploadVisible.value = true
}

function onFileChange(file: UploadFile) {
  pickedFile.value = (file.raw as File) ?? null
  pickedFileName.value = file.name
}

function onFileExceed(files: File[]) {
  // 只保留最新选中的那一份，避免重复点选后提交错文件
  const f = files[0]
  if (!f) return
  pickedFile.value = f
  pickedFileName.value = f.name
}

async function submitUpload() {
  if (!uploadForm.title.trim()) {
    ElMessage.warning('标题必填')
    return
  }
  if (uploadForm.visibility === 2 && !uploadForm.client_id) {
    ElMessage.warning('选择「仅指定客户」时必须指定客户')
    return
  }

  let payload: KbCreatePayload
  if (uploadForm.doc_type === 'file') {
    if (!pickedFile.value) {
      ElMessage.warning('请先选择 .txt / .md / .docx / .pdf 文件')
      return
    }
    payload = {
      doc_type: 'file',
      title: uploadForm.title.trim(),
      category: uploadForm.category,
      visibility: uploadForm.visibility,
      client_id: uploadForm.client_id ?? undefined,
      file: pickedFile.value,
    }
  } else {
    if (uploadForm.question.trim().length < 4) {
      ElMessage.warning('问题至少 4 个字')
      return
    }
    if (!uploadForm.answer.trim()) {
      ElMessage.warning('答案必填')
      return
    }
    payload = {
      doc_type: 'qa_pair',
      title: uploadForm.title.trim(),
      category: uploadForm.category,
      visibility: uploadForm.visibility,
      client_id: uploadForm.client_id ?? undefined,
      question: uploadForm.question.trim(),
      answer: uploadForm.answer.trim(),
    }
  }

  creating.value = true
  try {
    await createKbDocument(payload)
    ElMessage.success('已保存，切片完成即可检索')
    uploadVisible.value = false
    search()
  } catch (e) {
    ElMessage.error((e as ApiError)?.message || '保存失败')
  } finally {
    creating.value = false
  }
}

// ── 详情 / 删除 ─────────────────────────────────────────
type SlotRow = Record<PropertyKey, unknown>

const detailVisible = ref(false)
const detail = ref<KbDocumentDetail | null>(null)

async function openDetail(row: SlotRow) {
  detail.value = null
  detailVisible.value = true
  try {
    detail.value = await getKbDocument(Number(row.id))
  } catch (e) {
    detailVisible.value = false
    ElMessage.error((e as ApiError)?.message || '详情加载失败')
  }
}

async function removeDoc(row: SlotRow) {
  const id = Number(row.id)
  const title = String(row.title ?? '该文档')
  try {
    await ElMessageBox.confirm(`确认删除「${title}」？切片会一并删除，且不可恢复。`, '删除知识文档', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await deleteKbDocument(id)
    ElMessage.success('已删除')
    loadDocs()
  } catch (e) {
    ElMessage.error((e as ApiError)?.message || '删除失败')
  }
}

// 依赖 role 的首屏加载：role 由 /auth/me 异步就绪，onMounted 里读会拿到 null，
// 必须 watch + immediate（UsageView 上已经踩过一次这个坑）。
watch(
  canView,
  (v) => {
    if (!v) return
    loadDocs()
    loadClients()
  },
  { immediate: true },
)
</script>

<style scoped>
.kb-view {
  padding: 0 4px;
}
.hint {
  margin-left: 12px;
  color: #909399;
  font-size: 12px;
}
.center {
  text-align: center;
  margin-top: 8px;
}
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.card-sub {
  color: #909399;
  font-size: 12px;
  margin-left: 8px;
}
.ask-error {
  margin-top: 12px;
}
.answer-card {
  margin-top: 12px;
}
.answer-text {
  white-space: pre-wrap;
  line-height: 1.75;
  font-size: 14px;
}
.citations {
  margin-top: 16px;
}
.citations-title {
  font-size: 13px;
  color: #606266;
  margin-bottom: 8px;
}
.citation-item {
  border-left: 3px solid #409eff;
  background: #f5f7fa;
  padding: 8px 12px;
  margin-bottom: 8px;
  border-radius: 2px;
}
.citation-head {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: #303133;
  margin-bottom: 4px;
}
.citation-score {
  color: #909399;
  font-size: 12px;
}
.citation-content {
  white-space: pre-wrap;
  font-size: 13px;
  color: #606266;
  line-height: 1.6;
}
.disclaimer {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed #ebeef5;
  color: #909399;
  font-size: 12px;
}
.filter-card {
  margin-bottom: 12px;
}
.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
.chunks {
  margin-top: 16px;
  max-height: 46vh;
  overflow-y: auto;
}
.chunk-item {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 8px 12px;
  margin-bottom: 8px;
}
.chunk-head {
  font-size: 12px;
  color: #909399;
  margin-bottom: 6px;
}
.chunk-content {
  white-space: pre-wrap;
  font-size: 13px;
  line-height: 1.6;
}
.citation-doc {
  font-weight: 600;
}
</style>

