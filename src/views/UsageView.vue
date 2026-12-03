<template>
  <div class="usage-view" v-if="canView">
    <!-- 接口返回 403 的兜底空态 -->
    <el-empty v-if="forbidden" description="无权限查看用量" class="no-perm" />
    <template v-else>
    <!-- 顶部筛选 -->
    <el-card shadow="never" class="filter-card">
      <el-form :inline="true" class="filter-form">
        <el-form-item label="月份">
          <el-date-picker
            v-model="selectedPeriod"
            type="month"
            value-format="YYYY-MM"
            placeholder="选择月份"
            style="width: 160px"
            @change="loadAll"
          />
        </el-form-item>
        <el-form-item label="趋势范围">
          <el-radio-group v-model="trendDays" @change="loadTrend">
            <el-radio-button :value="7">近 7 天</el-radio-button>
            <el-radio-button :value="30">近 30 天</el-radio-button>
            <el-radio-button :value="90">近 90 天</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item>
          <el-button :loading="summaryLoading" @click="loadAll">刷新</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 四张 KPI 卡 -->
    <el-card shadow="never" class="kpi-card">
      <div class="kpi-grid">
        <div class="kpi-item">
          <div class="kpi-label">调用次数</div>
          <div class="kpi-value">{{ summaryLoaded ? formatInt(summary.totals.calls) : '—' }}</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">总 Token</div>
          <div class="kpi-value">{{ summaryLoaded ? formatInt(summary.totals.total_tokens) : '—' }}</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">计费 Token</div>
          <div class="kpi-value">{{ summaryLoaded ? formatInt(summary.totals.billed_tokens) : '—' }}</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">费用（元）</div>
          <div class="kpi-value">{{ summaryLoaded ? formatCost(summary.totals.cost) : '—' }}</div>
        </div>
      </div>
      <div class="kpi-footnote">
        口径说明：总 Token 含 is_billable=0 的赠送额度；计费 Token 与费用仅统计 is_billable=1 的消费。
      </div>
    </el-card>

    <!-- 额度 -->
    <el-card shadow="never" class="quota-card">
      <template #header>
        <div class="card-header">
          <span>Token 额度</span>
          <span class="card-sub">当月累计</span>
        </div>
      </template>
      <template v-if="!summaryLoaded">
        <div class="quota-loading">—</div>
      </template>
      <template v-else-if="summary.quota.tokens_limit > 0">
        <div class="quota-numbers">
          <span>已用 {{ formatInt(summary.quota.tokens_used) }}</span>
          <span>剩余 {{ formatInt(summary.quota.tokens_left) }}</span>
          <span>额度 {{ formatInt(summary.quota.tokens_limit) }}</span>
        </div>
        <el-progress
          :percentage="Math.min(100, summary.quota.used_pct)"
          :color="quotaProgressColor"
          :stroke-width="12"
          :format="() => `${summary.quota.used_pct.toFixed(2)}%`"
        />
      </template>
      <div v-else class="quota-unset">未设置额度</div>
    </el-card>

    <!-- 计费客户 -->
    <el-card shadow="never" class="billing-card">
      <template #header>
        <div class="card-header">
          <span>计费客户</span>
          <span v-if="summaryLoaded && summary.billing?.over_limit" class="over-limit-badge">超档</span>
        </div>
      </template>
      <template v-if="!summaryLoaded || !summary.billing">
        <div class="quota-loading">—</div>
      </template>
      <template v-else-if="summary.billing.client_limit > 0">
        <div class="billing-numbers">
          <span
            class="billing-text"
            :class="{ 'is-over': summary.billing!.over_limit }"
          >
            计费客户 {{ formatInt(summary.billing.client_used) }} / {{ formatInt(summary.billing.client_limit) }} 户
          </span>
          <span v-if="summary.billing.over_limit" class="over-limit-tip">
            已超档 {{ formatInt(summary.billing.over_count) }} 户，将按签约单价补差
          </span>
        </div>
        <el-progress
          :percentage="clientUsedPct"
          :color="summary.billing.over_limit ? '#F56C6C' : '#409EFF'"
          :stroke-width="6"
          :show-text="false"
        />
      </template>
      <template v-else>
        <div class="billing-numbers">
          <span
            class="billing-text"
            :class="{ 'is-over': summary.billing.over_limit }"
          >
            计费客户 {{ formatInt(summary.billing.client_used) }} 户（未设置上限）
          </span>
          <span v-if="summary.billing.over_limit" class="over-limit-tip">
            已超档 {{ formatInt(summary.billing.over_count) }} 户，将按签约单价补差
          </span>
        </div>
      </template>
    </el-card>

    <!-- 趋势图 -->
    <el-card shadow="never" class="trend-card">
      <template #header>
        <div class="card-header">
          <span>用量趋势（近 {{ trendDays }} 天）</span>
          <div class="legend">
            <span class="legend-dot dot-tokens"></span><span>Token</span>
            <span class="legend-dot dot-cost"></span><span>费用</span>
            <span class="legend-dot dot-calls"></span><span>调用</span>
          </div>
        </div>
      </template>
      <div v-loading="trendLoading" class="trend-wrap">
        <!-- 纯 SVG 折线图（无图表依赖） -->
        <svg
          v-if="trend.points.length > 0"
          :viewBox="`0 0 ${svgWidth} ${svgHeight}`"
          preserveAspectRatio="none"
          class="trend-svg"
        >
          <!-- 网格线 -->
          <g v-for="i in 5" :key="'grid-' + i">
            <line
              :x1="0"
              :x2="svgWidth"
              :y1="(svgPlotH / 4) * (i - 1)"
              :y2="(svgPlotH / 4) * (i - 1)"
              stroke="#e5e7eb"
              stroke-dasharray="3 3"
            />
          </g>

          <!-- Token 折线（左轴） -->
          <polyline
            :points="tokensPath"
            fill="none"
            stroke="#409EFF"
            stroke-width="2"
          />
          <!-- Cost 折线（右轴） -->
          <polyline
            :points="costPath"
            fill="none"
            stroke="#67C23A"
            stroke-width="2"
          />
          <!-- Calls 折线（虚线，右轴） -->
          <polyline
            :points="callsPath"
            fill="none"
            stroke="#E6A23C"
            stroke-width="1.5"
            stroke-dasharray="4 3"
          />

          <!-- 底部日期刻度 -->
          <text
            v-for="(p, idx) in dateTicks"
            :key="'tick-' + p"
            :x="xForIndex(idx, trend.points.length - 1)"
            :y="svgPlotH + 18"
            text-anchor="middle"
            font-size="11"
            fill="#909399"
          >{{ p }}</text>
        </svg>
        <el-empty v-else description="暂无数据" />
      </div>
    </el-card>

    <!-- 分组表：按类型 + 按成员 -->
    <el-row :gutter="12">
      <el-col :span="12">
        <el-card shadow="never" class="group-card">
          <template #header><span>按任务类型</span></template>
          <el-table :data="summary.by_type" v-loading="summaryLoading" size="small" empty-text="暂无数据">
            <el-table-column prop="task_type" label="类型" min-width="140">
              <template #default="{ row }">
                {{ TASK_TYPE_LABELS[row.task_type] ?? row.task_type }}
              </template>
            </el-table-column>
            <el-table-column prop="calls" label="调用" width="80" align="right">
              <template #default="{ row }">{{ formatInt(row.calls) }}</template>
            </el-table-column>
            <el-table-column prop="total_tokens" label="Token" width="120" align="right">
              <template #default="{ row }">{{ formatInt(row.total_tokens) }}</template>
            </el-table-column>
            <el-table-column prop="cost" label="费用" width="120" align="right">
              <template #default="{ row }">{{ formatCost(row.cost) }}</template>
            </el-table-column>
            <el-table-column prop="pct" label="占比" width="100" align="right">
              <template #default="{ row }">{{ row.pct.toFixed(1) }}%</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card shadow="never" class="group-card">
          <template #header><span>按成员</span></template>
          <el-table :data="summary.by_member" v-loading="summaryLoading" size="small" empty-text="暂无数据">
            <el-table-column prop="member_name" label="成员" min-width="120" />
            <el-table-column prop="calls" label="调用" width="80" align="right">
              <template #default="{ row }">{{ formatInt(row.calls) }}</template>
            </el-table-column>
            <el-table-column prop="total_tokens" label="Token" width="120" align="right">
              <template #default="{ row }">{{ formatInt(row.total_tokens) }}</template>
            </el-table-column>
            <el-table-column prop="cost" label="费用" width="120" align="right">
              <template #default="{ row }">{{ formatCost(row.cost) }}</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>

    <!-- 明细表 -->
    <el-card shadow="never" class="detail-card">
      <template #header>
        <div class="card-header">
          <span>用量明细</span>
          <div class="detail-filter">
            <el-select
              v-model="detailTaskType"
              clearable
              placeholder="全部类型"
              style="width: 160px"
              size="small"
            >
              <el-option
                v-for="(label, val) in TASK_TYPE_LABELS"
                :key="val"
                :label="label"
                :value="val"
              />
            </el-select>
            <el-select
              v-model="detailStatus"
              clearable
              placeholder="全部状态"
              style="width: 140px"
              size="small"
            >
              <el-option
                v-for="(label, val) in TASK_STATUS_LABELS"
                :key="val"
                :label="label"
                :value="Number(val)"
              />
            </el-select>
            <el-button size="small" type="primary" @click="loadTasks">查询</el-button>
          </div>
        </div>
      </template>
      <el-table :data="tasks.items" v-loading="tasksLoading" size="small" empty-text="暂无明细">
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="task_type" label="类型" width="140">
          <template #default="{ row }">
            {{ TASK_TYPE_LABELS[row.task_type] ?? row.task_type }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag v-if="row.status != null" :type="STATUS_TAG_TYPE[row.status]" effect="light" size="small">
              {{ TASK_STATUS_LABELS[row.status] ?? row.status }}
            </el-tag>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="输入" width="100" align="right">
          <template #default="{ row }">{{ formatInt(row.input_tokens) }}</template>
        </el-table-column>
        <el-table-column label="输出" width="100" align="right">
          <template #default="{ row }">{{ formatInt(row.output_tokens) }}</template>
        </el-table-column>
        <el-table-column label="合计" width="100" align="right">
          <template #default="{ row }">{{ formatInt(row.total_tokens) }}</template>
        </el-table-column>
        <el-table-column label="费用" width="120" align="right">
          <template #default="{ row }">
            {{ formatCost(row.cost) }}
            <el-tag v-if="!row.is_billable" type="info" effect="plain" size="small" class="gift-tag">赠送</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.occurred_at) }}
          </template>
        </el-table-column>
      </el-table>
      <div class="pagination-bar">
        <el-pagination
          v-model:current-page="tasksPage"
          v-model:page-size="tasksPerPage"
          :total="tasks.total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          background
          @current-change="loadTasks"
          @size-change="handleTasksSizeChange"
        />
      </div>
    </el-card>
    </template>
  </div>

  <!-- 无权限页（canView=false） -->
  <el-empty v-else description="当前角色无权查看用量" class="no-perm" />
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  getUsageSummary,
  getUsageTrend,
  getUsageTasks,
  type AiTaskStatus,
  type UsageSummary,
  type UsageTaskQuery,
  type UsageTasksResult,
  type UsageTrend,
} from '../api/usage'
import { canForRole } from '../constants/permissions'
import { useAuthStore } from '../stores/auth'

// ---------------------------------------------------------------------------
// Permissions
// ---------------------------------------------------------------------------

const auth = useAuthStore()
const canView = computed(() => canForRole(auth.role ?? 'viewer', 'usage.view'))

// 首屏状态标记：summary 首次成功返回后 skeleton → 真实数据
const summaryLoaded = ref(false)
const forbidden = ref(false)
let loadAllInFlight = false

function isApi403(err: unknown): boolean {
  const code = (err as { code?: number | string } | null | undefined)?.code
  return code === 403 || code === '403'
}

async function loadAllGuarded() {
  if (loadAllInFlight) return
  loadAllInFlight = true
  forbidden.value = false
  try {
    await Promise.all([loadSummary(), loadTrend(), loadTasks()])
  } finally {
    loadAllInFlight = false
  }
}

// ---------------------------------------------------------------------------
// Label maps
// ---------------------------------------------------------------------------

const TASK_TYPE_LABELS: Record<string, string> = {
  ocr_extract: 'OCR 解析',
  voucher_summary: '凭证摘要',
  risk_check: '风险筛查',
  kb_query: '知识库问答',
  kb_embedding: '知识库向量化',
}

const TASK_STATUS_LABELS: Record<number, string> = {
  1: '排队中',
  2: '执行中',
  3: '成功',
  4: '失败',
  5: '超时',
  6: '已取消',
}

const STATUS_TAG_TYPE: Record<number, 'info' | 'primary' | 'success' | 'danger' | 'warning'> = {
  1: 'info',
  2: 'primary',
  3: 'success',
  4: 'danger',
  5: 'warning',
  6: 'info',
}

// ---------------------------------------------------------------------------
// 顶部筛选
// ---------------------------------------------------------------------------

function defaultPeriod(): string {
  return new Date().toISOString().slice(0, 7)
}

const selectedPeriod = ref<string>(defaultPeriod())
const trendDays = ref<7 | 30 | 90>(30)

// ---------------------------------------------------------------------------
// 汇总
// ---------------------------------------------------------------------------

const summaryLoading = ref(false)
const summary = reactive<UsageSummary>(emptySummary())

function emptySummary(): UsageSummary {
  return {
    period: '',
    totals: {
      calls: 0,
      input_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
      billed_tokens: 0,
      cost: 0,
      non_billable_calls: 0,
    },
    by_type: [],
    by_member: [],
    quota: {
      tokens_limit: 0,
      tokens_used: 0,
      tokens_left: 0,
      used_pct: 0,
    },
  }
}

async function loadSummary() {
  summaryLoading.value = true
  try {
    const res = await getUsageSummary(selectedPeriod.value || undefined)
    Object.assign(summary, res)
    summaryLoaded.value = true
  } catch (err: unknown) {
    if (isApi403(err)) {
      forbidden.value = true
    } else {
      const msg = err instanceof Error ? err.message : '加载汇总失败'
      ElMessage.error(msg)
      Object.assign(summary, emptySummary())
    }
  } finally {
    summaryLoading.value = false
  }
}

// ---------------------------------------------------------------------------
// 趋势
// ---------------------------------------------------------------------------

const trendLoading = ref(false)
const trend = reactive<UsageTrend>({ days: 30, granularity: 'day', points: [] })

async function loadTrend() {
  trendLoading.value = true
  try {
    const res = await getUsageTrend(trendDays.value)
    Object.assign(trend, res)
  } catch (err: unknown) {
    if (isApi403(err)) {
      forbidden.value = true
    } else {
      const msg = err instanceof Error ? err.message : '加载趋势失败'
      ElMessage.error(msg)
      trend.points = []
    }
  } finally {
    trendLoading.value = false
  }
}

async function loadAll() {
  await loadAllGuarded()
}

// ---------------------------------------------------------------------------
// 任务明细
// ---------------------------------------------------------------------------

const tasksLoading = ref(false)
const tasks = reactive<UsageTasksResult>({
  items: [],
  page: 1,
  per_page: 20,
  total: 0,
  last_page: 1,
})

const tasksPage = ref(1)
const tasksPerPage = ref(20)
const detailTaskType = ref<string | ''>('')
const detailStatus = ref<number | null>(null)

async function loadTasks() {
  tasksLoading.value = true
  try {
    const query: UsageTaskQuery = {
      page: tasksPage.value,
      per_page: Math.min(Math.max(1, tasksPerPage.value), 100),
    }
    if (detailTaskType.value) query.task_type = detailTaskType.value as never
    if (detailStatus.value != null) query.status = detailStatus.value as AiTaskStatus
    const res = await getUsageTasks(query)
    Object.assign(tasks, res)
  } catch (err: unknown) {
    if (isApi403(err)) {
      forbidden.value = true
    } else {
      const msg = err instanceof Error ? err.message : '加载明细失败'
      ElMessage.error(msg)
      tasks.items = []
      tasks.total = 0
    }
  } finally {
    tasksLoading.value = false
  }
}

function handleTasksSizeChange(size: number) {
  tasksPerPage.value = size
  tasksPage.value = 1
  loadTasks()
}

// ---------------------------------------------------------------------------
// 额度条颜色
// ---------------------------------------------------------------------------

const quotaProgressColor = computed(() => {
  const p = summary.quota.used_pct
  if (p >= 100) return '#F56C6C'
  if (p >= 80) return '#E6A23C'
  return '#67C23A'
})

const clientUsedPct = computed(() => {
  const b = summary.billing
  if (!b || b.client_limit <= 0) return 0
  return Math.min(100, (b.client_used / b.client_limit) * 100)
})

// ---------------------------------------------------------------------------
// 格式化
// ---------------------------------------------------------------------------

function formatInt(n: number | null | undefined): string {
  if (n == null) return '0'
  return Math.round(n).toLocaleString('en-US')
}

function formatCost(n: number | null | undefined): string {
  if (n == null) return '¥0.0000'
  return `¥${Number(n).toFixed(4)}`
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// ---------------------------------------------------------------------------
// SVG 折线图
// ---------------------------------------------------------------------------

const svgWidth = 900
const svgPlotH = 260 // 绘图区高度（不含底部日期标签）
const svgHeight = 300

function xForIndex(idx: number, maxIdx: number): number {
  if (maxIdx <= 0) return 0
  const padding = 20
  const innerW = svgWidth - padding * 2
  return padding + (innerW * idx) / maxIdx
}

const tokensPath = computed(() => buildPath((p) => p.total_tokens))
const costPath = computed(() => buildPath((p) => p.cost))
const callsPath = computed(() => buildPath((p) => p.calls))

function buildPath(getter: (p: { total_tokens: number; cost: number; calls: number }) => number): string {
  const pts = trend.points
  if (pts.length === 0) return ''
  const maxVal = Math.max(1, ...pts.map((p) => getter(p))) // 避免除 0
  const padding = 20
  const innerH = svgPlotH - padding * 2
  const maxIdx = pts.length - 1
  return pts
    .map((p, i) => {
      const x = xForIndex(i, maxIdx)
      const v = getter(p)
      // 上下翻转：svg y 轴向下
      const y = padding + innerH * (1 - v / maxVal)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

// 日期刻度：避免 90 天挤爆，按天数选间隔
const dateTicks = computed(() => {
  const pts = trend.points
  if (pts.length === 0) return []
  const interval = trendDays.value <= 7 ? 1 : trendDays.value <= 30 ? 5 : 10
  const out: string[] = []
  for (let i = 0; i < pts.length; i += interval) {
    const d = pts[i].date
    // 2026-11-01 → 11/01
    out.push(`${d.slice(5, 7)}/${d.slice(8, 10)}`)
  }
  // 保证最后一个点也显示
  const last = pts[pts.length - 1].date
  const lastLabel = `${last.slice(5, 7)}/${last.slice(8, 10)}`
  if (out[out.length - 1] !== lastLabel) out.push(lastLabel)
  return out
})

// ---------------------------------------------------------------------------
// init — 首屏不再等 role：有 token 就立即并发三个 usage 请求。
// watch(canView) 保留为兜底（auth.role 从 null 变为 owner 时补触发一次），
// 通过 summaryLoaded + loadAllInFlight 防重复。
onMounted(() => {
  if (auth.isLoggedIn) {
    loadAllGuarded()
  }
})

watch(canView, (v) => {
  if (!v) return
  if (summaryLoaded.value || loadAllInFlight) return // 防重复：onMounted 已发 / 正在发
  loadAllGuarded()
}, { immediate: true })
</script>

<style scoped>
.usage-view {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-card,
.kpi-card,
.quota-card,
.billing-card,
.trend-card,
.group-card,
.detail-card {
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

/* KPI 卡 */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 24px;
  text-align: center;
}

.kpi-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 6px;
}

.kpi-value {
  font-size: 28px;
  font-weight: 600;
  color: var(--el-color-primary);
  font-variant-numeric: tabular-nums;
}

.kpi-footnote {
  margin-top: 14px;
  padding: 10px 14px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.6;
}

/* 额度 */
.quota-numbers {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 10px;
}

.quota-unset {
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  padding: 20px 0;
}

.quota-loading {
  text-align: center;
  color: var(--el-text-color-placeholder);
  font-size: 22px;
  font-weight: 600;
  padding: 20px 0;
}

/* 计费客户 */
.billing-numbers {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: var(--el-text-color-regular);
  margin-bottom: 10px;
  gap: 12px;
}

.billing-text {
  font-weight: 500;
}

.billing-text.is-over {
  color: var(--el-color-danger);
}

.over-limit-tip {
  color: var(--el-color-danger);
  font-size: 12px;
  white-space: nowrap;
}

.over-limit-badge {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger);
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
}

/* 趋势 */
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.card-sub {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.legend {
  display: flex;
  gap: 14px;
  align-items: center;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.legend-dot {
  display: inline-block;
  width: 12px;
  height: 3px;
  margin-right: 4px;
  vertical-align: middle;
}

.dot-tokens { background: #409EFF; }
.dot-cost { background: #67C23A; }
.dot-calls { background: #E6A23C; }

.trend-wrap {
  min-height: 300px;
}

.trend-svg {
  width: 100%;
  height: 300px;
  display: block;
}

/* 明细表 */
.detail-filter {
  display: flex;
  gap: 8px;
  align-items: center;
}

.gift-tag {
  margin-left: 6px;
  vertical-align: middle;
}

.pagination-bar {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}

.no-perm {
  padding-top: 120px;
}
</style>
