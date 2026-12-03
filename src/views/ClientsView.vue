<template>
  <div class="clients-view">
    <!-- 筛选卡片 -->
    <el-card shadow="never" class="filter-card">
      <el-form :inline="true" :model="queryForm" class="filter-form">
        <el-form-item label="状态">
          <el-select v-model="queryForm.status" clearable placeholder="全部" style="width: 140px">
            <el-option
              v-for="(label, val) in STATUS_LABELS"
              :key="val"
              :label="label"
              :value="Number(val)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="纳税人类型">
          <el-select v-model="queryForm.taxpayer_type" clearable placeholder="全部" style="width: 140px">
            <el-option label="小规模" :value="1" />
            <el-option label="一般纳税人" :value="2" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="queryForm.keyword"
            placeholder="客户名称 / 信用代码"
            clearable
            style="width: 240px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="listLoading" @click="handleSearch">查询</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 工具栏 + 表格 -->
    <el-card shadow="never" class="table-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <el-button
            v-if="canManage"
            type="primary"
            @click="openCreate"
          >
            <el-icon><Plus /></el-icon> 新建客户
          </el-button>
        </div>
        <div class="toolbar-right">
          <el-button :loading="listLoading" @click="loadList">刷新</el-button>
        </div>
      </div>

      <div class="table-scroll-wrap">
        <el-table
          :data="items"
          v-loading="listLoading"
          row-key="id"
          empty-text="还没有客户档案，先建一个再上传票据"
          style="width: 100%"
          :style="{ minWidth: wide ? '1320px' : '1100px' }"
        >
          <el-table-column prop="name" label="客户名称" min-width="200" show-overflow-tooltip />
          <el-table-column prop="credit_code" label="统一社会信用代码" width="200">
            <template #default="{ row }">
              {{ row.credit_code ?? '-' }}
            </template>
          </el-table-column>
          <el-table-column label="纳税人类型" width="120">
            <template #default="{ row }">
              {{ row.taxpayer_type === 2 ? '一般纳税人' : '小规模' }}
            </template>
          </el-table-column>
          <el-table-column v-if="wide" label="会计准则" width="110">
            <template #default="{ row }">
              {{ row.accounting_standard === 2 ? '企业' : '小企业' }}
            </template>
          </el-table-column>
          <el-table-column label="负责人" width="100">
            <template #default="{ row }">
              {{ row.manager_name ?? row.owner_name ?? '—' }}
            </template>
          </el-table-column>
          <el-table-column v-if="wide" label="月费" width="110">
            <template #default="{ row }">
              {{ row.monthly_fee != null ? `¥${Number(row.monthly_fee).toFixed(2)}` : '-' }}
            </template>
          </el-table-column>
          <el-table-column label="服务起止" width="220">
            <template #default="{ row }">
              {{ row.service_start_date ?? '-' }} ~ {{ row.service_end_date ?? '-' }}
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="STATUS_TAG_TYPE[row.status]" effect="light">
                {{ STATUS_LABELS[row.status] ?? row.status }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column
            v-if="canManage"
            label="操作"
            width="160"
            :fixed="wide ? 'right' : false"
          >
            <template #default="{ row }">
              <el-button type="primary" link size="small" :loading="editingId === row.id" @click="handleEdit(row)">
                编辑
              </el-button>
              <el-popconfirm
                title="确认停服？停服后该客户的历史票据会保留，且不可新建同名客户（信用代码全局唯一）。"
                confirm-button-text="确认停服"
                cancel-button-text="取消"
                confirm-button-type="danger"
                :loading="deletingId === row.id"
                @confirm="handleDelete(row)"
              >
                <template #reference>
                  <el-button type="danger" link size="small" :loading="deletingId === row.id">停服</el-button>
                </template>
              </el-popconfirm>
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

    <!-- 新建 / 编辑 共用 dialog -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEditMode ? '编辑客户' : '新建客户'"
      width="640px"
      top="6vh"
      append-to-body
      :close-on-click-modal="false"
      @closed="resetDialog"
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="120px"
      >
        <el-form-item label="客户名称" prop="name">
          <el-input v-model="form.name" maxlength="120" show-word-limit placeholder="企业全称" />
        </el-form-item>
        <el-form-item label="统一社会信用代码" prop="credit_code">
          <el-input
            v-model="form.credit_code"
            maxlength="18"
            show-word-limit
            placeholder="18 位，可空"
          />
        </el-form-item>
        <el-form-item label="纳税人类型" prop="taxpayer_type">
          <el-select v-model="form.taxpayer_type" placeholder="请选择" style="width: 100%">
            <el-option label="小规模" :value="1" />
            <el-option label="一般纳税人" :value="2" />
          </el-select>
        </el-form-item>
        <el-form-item label="会计准则" prop="accounting_standard">
          <el-select v-model="form.accounting_standard" placeholder="请选择" style="width: 100%">
            <el-option label="小企业会计准则" :value="1" />
            <el-option label="企业会计准则" :value="2" />
          </el-select>
        </el-form-item>
        <el-form-item label="服务项目">
          <el-checkbox-group v-model="form.service_items">
            <el-checkbox value="bookkeeping">记账</el-checkbox>
            <el-checkbox value="annual_report">年报</el-checkbox>
            <el-checkbox value="tax_filing">报税</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="月费">
          <el-input-number
            v-model="form.monthly_fee"
            :min="0"
            :precision="2"
            :step="100"
            controls-position="right"
            placeholder="0.00"
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="服务开始日期">
          <el-date-picker
            v-model="form.service_start_date"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择日期"
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="服务结束日期">
          <el-date-picker
            v-model="form.service_end_date"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择日期（可空）"
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="负责人 ID">
          <el-input-number
            v-model="form.owner_member_id"
            :min="1"
            controls-position="right"
            placeholder="留空=调用者自身"
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" placeholder="选择状态" style="width: 200px">
            <el-option label="正常" :value="1" />
            <el-option label="暂停" :value="2" />
            <el-option label="终止" :value="0" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ isEditMode ? '保存' : '创建' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import {
  createClient,
  deleteClient,
  getClient,
  listClients,
  updateClient,
  type ClientDetail,
  type ClientBrief,
  type ClientQuery,
  type CreateClientPayload,
  type UpdateClientPayload,
} from '../api/clients'
import { canForRole } from '../constants/permissions'
import { useAuthStore } from '../stores/auth'

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

const auth = useAuthStore()
const canManage = computed(() => canForRole(auth.role ?? 'viewer', 'client.manage'))

// ---------------------------------------------------------------------------
// Status / label maps
// ---------------------------------------------------------------------------

const STATUS_LABELS: Record<number, string> = {
  1: '正常',
  2: '暂停',
  0: '终止',
}

const STATUS_TAG_TYPE: Record<number, 'success' | 'warning' | 'info'> = {
  1: 'success',
  2: 'warning',
  0: 'info',
}

// ---------------------------------------------------------------------------
// Filter + list
// ---------------------------------------------------------------------------

const listLoading = ref(false)
const items = ref<ClientBrief[]>([])
const pagination = reactive({ page: 1, per_page: 20, total: 0 })

const queryForm = reactive<ClientQuery>({
  status: undefined,
  taxpayer_type: undefined,
  keyword: undefined,
})

async function loadList() {
  listLoading.value = true
  try {
    const res = await listClients({
      ...queryForm,
      page: pagination.page,
      per_page: pagination.per_page,
    })
    items.value = res.items ?? []
    pagination.total = res.total ?? 0
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '加载列表失败'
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
  queryForm.status = undefined
  queryForm.taxpayer_type = undefined
  queryForm.keyword = undefined
  pagination.page = 1
  loadList()
}

function handleSizeChange(size: number) {
  pagination.per_page = size
  pagination.page = 1
  loadList()
}

// el-table slot 传入的 row 是 DefaultRow (Record<PropertyKey, unknown>)，
// Element Plus 泛型推断在模板侧不穿透，函数参数接受宽类型，内部按约定字段取值。
type SlotRow = Record<PropertyKey, unknown>

// ---------------------------------------------------------------------------
// 停服（软删）
// ---------------------------------------------------------------------------

const deletingId = ref<number | null>(null)

async function handleDelete(row: SlotRow) {
  const id = Number(row.id)
  const name = String(row.name ?? '客户')
  deletingId.value = id
  try {
    await deleteClient(id)
    ElMessage.success(`已停服：${name}`)
    loadList()
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '停服失败'
    ElMessage.error(msg)
  } finally {
    deletingId.value = null
  }
}

// ---------------------------------------------------------------------------
// Dialog state
// ---------------------------------------------------------------------------

// Frontend form model: service_items is always an array (never null),
// because el-checkbox-group v-model does not accept null.
type ServiceItem = 'bookkeeping' | 'annual_report' | 'tax_filing'
interface ClientForm {
  name: string
  credit_code: string | null
  taxpayer_type: 1 | 2
  accounting_standard: 1 | 2
  service_items: ServiceItem[]
  monthly_fee: number | null
  service_start_date: string | null
  service_end_date: string | null
  owner_member_id: number | null
  status: 0 | 1 | 2
  remark: string | null
}

const dialogVisible = ref(false)
const isEditMode = ref(false)
const editingId = ref<number | null>(null)
const submitting = ref(false)
const formRef = ref<FormInstance>()

const todayStr = () => new Date().toISOString().slice(0, 10)

function emptyForm(): ClientForm {
  return {
    name: '',
    credit_code: null,
    taxpayer_type: 1,
    accounting_standard: 1,
    service_items: [],
    monthly_fee: null,
    service_start_date: todayStr(),
    service_end_date: null,
    owner_member_id: null,
    status: 1,
    remark: null,
  }
}

const form = reactive<ClientForm>(emptyForm())

// 保存初始快照用于部分更新 diff
let initialSnapshot: Record<string, unknown> = {}

function snapshotForm() {
  initialSnapshot = { ...form } as unknown as Record<string, unknown>
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const rules: FormRules<ClientForm> = {
  name: [{ required: true, message: '请填写客户名称', trigger: 'blur' }],
  credit_code: [
    {
      validator: (_rule, value, cb) => {
        if (value && value.length !== 18) {
          cb(new Error('信用代码应为 18 位，可留空'))
        } else {
          cb()
        }
      },
      trigger: 'blur',
    },
  ],
  taxpayer_type: [{ required: true, message: '请选择纳税人类型', trigger: 'change' }],
  accounting_standard: [{ required: true, message: '请选择会计准则', trigger: 'change' }],
  service_start_date: [
    {
      validator: (_rule, value, cb) => {
        if (form.service_end_date && value && form.service_end_date < value) {
          cb(new Error('结束日期不能早于开始日期'))
        } else {
          cb()
        }
      },
      trigger: 'blur',
    },
  ],
}

// ---------------------------------------------------------------------------
// Create / Edit open
// ---------------------------------------------------------------------------

function openCreate() {
  isEditMode.value = false
  editingId.value = null
  Object.assign(form, emptyForm())
  snapshotForm()
  dialogVisible.value = true
}

async function handleEdit(row: SlotRow) {
  const id = Number(row.id)
  isEditMode.value = true
  editingId.value = id
  try {
    const detail = await getClient(id)
    // 用详情初始化（比列表 DTO 全，含 remark、owner_member_id 等）
    Object.assign(form, detailToForm(detail))
    snapshotForm()
    dialogVisible.value = true
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '加载客户详情失败'
    ElMessage.error(msg)
  } finally {
    editingId.value = null
  }
}

function detailToForm(d: ClientDetail): ClientForm {
  return {
    name: d.name,
    credit_code: d.credit_code,
    taxpayer_type: d.taxpayer_type,
    accounting_standard: d.accounting_standard,
    service_items: d.service_items ? [...d.service_items] : [],
    monthly_fee: d.monthly_fee,
    service_start_date: d.service_start_date,
    service_end_date: d.service_end_date,
    owner_member_id: d.owner_member_id,
    status: d.status,
    remark: d.remark,
  }
}

// ---------------------------------------------------------------------------
// Submit (create or partial update)
// ---------------------------------------------------------------------------

function normalizeEmpty(value: unknown): unknown {
  // 空字符串 → null，方便 diff
  if (value === '') return null
  return value
}

function buildPartialPayload(): UpdateClientPayload {
  const out: UpdateClientPayload = {}
  const keys: (keyof ClientForm)[] = [
    'name',
    'credit_code',
    'taxpayer_type',
    'accounting_standard',
    'service_items',
    'monthly_fee',
    'service_start_date',
    'service_end_date',
    'owner_member_id',
    'status',
    'remark',
  ]
  for (const k of keys) {
    const cur = normalizeEmpty(form[k])
    const prev = normalizeEmpty(initialSnapshot[k as string])
    if (JSON.stringify(cur) !== JSON.stringify(prev)) {
      // 只有用户改了才进 payload
      ;(out as Record<string, unknown>)[k as string] = cur
    }
  }
  return out
}

async function handleSubmit() {
  if (!formRef.value) return
  try {
    await formRef.value.validate()
  } catch {
    return
  }

  submitting.value = true
  try {
    if (isEditMode.value && editingId.value != null) {
      // 部分更新：只提交用户改过的字段
      const partial = buildPartialPayload()
      if (Object.keys(partial).length === 0) {
        ElMessage.info('没有需要保存的改动')
        dialogVisible.value = false
        return
      }
      await updateClient(editingId.value, partial)
      ElMessage.success('保存成功')
    } else {
      await createClient(form)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    loadList()
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : (isEditMode.value ? '保存失败' : '创建失败')
    ElMessage.error(msg)
  } finally {
    submitting.value = false
  }
}

// ---------------------------------------------------------------------------
// Close
// ---------------------------------------------------------------------------

function resetDialog() {
  Object.assign(form, emptyForm())
  formRef.value?.resetFields()
  isEditMode.value = false
  editingId.value = null
  initialSnapshot = {}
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
.clients-view {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-card,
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
  margin-bottom: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.table-scroll-wrap {
  overflow-x: auto;
}

.pagination-bar {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}
</style>
