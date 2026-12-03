<template>
  <div class="settings-view">
    <!-- 加载失败提示 -->
    <el-alert
      v-if="errorMsg"
      :title="errorMsg"
      type="error"
      :closable="false"
      show-icon
      class="error-alert"
    />

    <!-- 骨架屏 -->
    <template v-if="loading">
      <el-skeleton :rows="5" animated class="skeleton" />
    </template>

    <template v-else-if="tenant">
      <!-- 顶部信息卡 -->
      <el-card shadow="never" class="info-card">
        <div class="info-grid">
          <div class="info-main">
            <div class="info-company">{{ tenant.name }}</div>
            <div class="info-code">租户编码：{{ tenant.code }}</div>
          </div>
          <div class="info-tags">
            <el-tag :type="planTagType" effect="light">{{ PLAN_LABELS[tenant.plan_code] ?? tenant.plan_code }}</el-tag>
            <el-tag :type="tenant.billing_cycle === 1 ? 'primary' : 'success'" effect="plain">
              {{ BILLING_LABELS[tenant.billing_cycle] ?? '未知' }}
            </el-tag>
          </div>
        </div>

        <el-divider />

        <div class="date-grid">
          <div class="date-item">
            <div class="date-label">套餐生效日</div>
            <div class="date-value">{{ tenant.plan_started_at ? formatDate(tenant.plan_started_at) : '-' }}</div>
          </div>
          <div class="date-item">
            <div class="date-label">套餐到期日</div>
            <div class="date-value" :class="expiryClass">
              {{ tenant.plan_expires_at ? formatDate(tenant.plan_expires_at) : '永久' }}
              <span v-if="expiryBadge" class="expiry-badge">{{ expiryBadge }}</span>
            </div>
          </div>
        </div>
      </el-card>

      <!-- 额度区 -->
      <el-card shadow="never" class="quota-card">
        <template #header><span>额度使用</span></template>
        <div class="quota-list">
          <!-- members -->
          <div class="quota-row">
            <div class="quota-name">团队成员</div>
            <div class="quota-body">
              <div class="quota-numbers">
                <span class="quota-used">{{ fmtInt(tenant.quotas.members.used) }}</span>
                <span class="quota-sep">/</span>
                <span class="quota-limit">{{ fmtLimit(tenant.quotas.members.limit) }}</span>
              </div>
              <el-progress
                v-if="tenant.quotas.members.limit > 0"
                :percentage="pct(tenant.quotas.members.used, tenant.quotas.members.limit)"
                :color="progressColor(tenant.quotas.members.used, tenant.quotas.members.limit)"
                :stroke-width="10"
              />
              <div v-else class="quota-unset">未设置上限</div>
            </div>
          </div>

          <!-- clients -->
          <div class="quota-row">
            <div class="quota-name">客户数量</div>
            <div class="quota-body">
              <div class="quota-numbers">
                <span class="quota-used">{{ fmtInt(tenant.quotas.clients.used) }}</span>
                <span class="quota-sep">/</span>
                <span class="quota-limit">{{ fmtLimit(tenant.quotas.clients.limit) }}</span>
              </div>
              <el-progress
                v-if="tenant.quotas.clients.limit > 0"
                :percentage="pct(tenant.quotas.clients.used, tenant.quotas.clients.limit)"
                :color="progressColor(tenant.quotas.clients.used, tenant.quotas.clients.limit)"
                :stroke-width="10"
              />
              <div v-else class="quota-unset">未设置上限</div>
            </div>
          </div>

          <!-- documents -->
          <div class="quota-row">
            <div class="quota-name">单据数量</div>
            <div class="quota-body">
              <div class="quota-numbers">
                <span class="quota-used">{{ fmtInt(tenant.quotas.documents.used) }}</span>
                <span class="quota-sep">/</span>
                <span class="quota-limit">{{ fmtLimit(tenant.quotas.documents.limit) }}</span>
              </div>
              <el-progress
                v-if="tenant.quotas.documents.limit > 0"
                :percentage="pct(tenant.quotas.documents.used, tenant.quotas.documents.limit)"
                :color="progressColor(tenant.quotas.documents.used, tenant.quotas.documents.limit)"
                :stroke-width="10"
              />
              <div v-else class="quota-unset">未设置上限</div>
            </div>
          </div>

          <!-- tokens -->
          <div class="quota-row">
            <div class="quota-name">AI Token</div>
            <div class="quota-body">
              <div class="quota-numbers">
                <span class="quota-used">{{ fmtInt(tenant.quotas.tokens.used) }}</span>
                <span class="quota-sep">/</span>
                <span class="quota-limit">{{ fmtLimit(tenant.quotas.tokens.limit) }}</span>
              </div>
              <el-progress
                v-if="tenant.quotas.tokens.limit > 0"
                :percentage="pct(tenant.quotas.tokens.used, tenant.quotas.tokens.limit)"
                :color="progressColor(tenant.quotas.tokens.used, tenant.quotas.tokens.limit)"
                :stroke-width="10"
              />
              <div v-else class="quota-unset">未设置上限</div>
            </div>
          </div>

          <!-- ai_concurrency -->
          <div class="quota-row">
            <div class="quota-name">AI 并发</div>
            <div class="quota-body">
              <div class="quota-numbers">
                <span class="quota-used">{{ fmtInt(tenant.quotas.ai_concurrency.used) }}</span>
                <span class="quota-sep">/</span>
                <span class="quota-limit">{{ fmtLimit(tenant.quotas.ai_concurrency.limit) }}</span>
              </div>
              <el-progress
                v-if="tenant.quotas.ai_concurrency.limit > 0"
                :percentage="pct(tenant.quotas.ai_concurrency.used, tenant.quotas.ai_concurrency.limit)"
                :color="progressColor(tenant.quotas.ai_concurrency.used, tenant.quotas.ai_concurrency.limit)"
                :stroke-width="10"
              />
              <div v-else class="quota-unset">未设置上限</div>
              <div class="concurrency-extra">
                <el-tag type="primary" effect="plain" size="small">执行中 {{ tenant.quotas.ai_concurrency.running }}</el-tag>
                <el-tag type="info" effect="plain" size="small">排队中 {{ tenant.quotas.ai_concurrency.queued }}</el-tag>
              </div>
            </div>
          </div>

          <!-- storage_mb -->
          <div class="quota-row">
            <div class="quota-name">存储空间</div>
            <div class="quota-body">
              <div class="quota-numbers">
                <span class="quota-used">{{ fmtStorage(tenant.quotas.storage_mb.used) }}</span>
                <span class="quota-sep">/</span>
                <span class="quota-limit">{{ fmtStorageLimit(tenant.quotas.storage_mb.limit) }}</span>
              </div>
              <el-progress
                v-if="tenant.quotas.storage_mb.limit > 0"
                :percentage="pct(tenant.quotas.storage_mb.used, tenant.quotas.storage_mb.limit)"
                :color="progressColor(tenant.quotas.storage_mb.used, tenant.quotas.storage_mb.limit)"
                :stroke-width="10"
              />
              <div v-else class="quota-unset">未设置上限</div>
            </div>
          </div>
        </div>

        <div class="quota-footnote">额度调整请联系服务方</div>
      </el-card>

      <!-- 联系人 -->
      <el-card shadow="never" class="contact-card">
        <template #header><span>联系人信息</span></template>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="联系人">{{ tenant.contact.contact_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="联系电话">{{ tenant.contact.contact_phone || '-' }}</el-descriptions-item>
          <el-descriptions-item label="邮箱" :span="2">{{ tenant.contact.contact_email || '-' }}</el-descriptions-item>
        </el-descriptions>
      </el-card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getTenant, type TenantDetail } from '@/api/tenant'
import { errorText } from '@/utils/errorText'

// ---------------------------------------------------------------------------
// 状态
// ---------------------------------------------------------------------------

const loading = ref(true)
const errorMsg = ref('')
const tenant = ref<TenantDetail | null>(null)

async function load() {
  loading.value = true
  errorMsg.value = ''
  try {
    tenant.value = await getTenant()
  } catch (err: unknown) {
    const msg = errorText(err, '加载租户信息失败')
    errorMsg.value = msg
  } finally {
    loading.value = false
  }
}

onMounted(load)

// ---------------------------------------------------------------------------
// 套餐 / 计费 标签映射
// ---------------------------------------------------------------------------

const PLAN_LABELS: Record<string, string> = {
  trial: '试用版',
  basic: '基础版',
  pro: '专业版',
  enterprise: '企业版',
}

const BILLING_LABELS: Record<number, string> = {
  1: '年付',
  2: '月付',
}

const planTagType = computed<'info' | 'primary' | 'success' | 'warning' | 'danger'>(() => {
  const c = tenant.value?.plan_code
  switch (c) {
    case 'enterprise': return 'danger'
    case 'pro': return 'primary'
    case 'basic': return 'success'
    case 'trial': return 'info'
    default: return 'info'
  }
})

// ---------------------------------------------------------------------------
// 到期日高亮
// ---------------------------------------------------------------------------

interface ExpiryState {
  cls: string
  badge: string
}

const expiryState = computed<ExpiryState>(() => {
  const exp = tenant.value?.plan_expires_at
  if (!exp) return { cls: '', badge: '' }
  const now = Date.now()
  const expMs = new Date(exp).getTime()
  if (Number.isNaN(expMs)) return { cls: '', badge: '' }
  const daysLeft = Math.ceil((expMs - now) / (1000 * 60 * 60 * 24))
  if (daysLeft < 0) return { cls: 'expired', badge: `已过期 ${-daysLeft} 天` }
  if (daysLeft <= 30) return { cls: 'soon', badge: `剩余 ${daysLeft} 天` }
  return { cls: '', badge: `剩余 ${daysLeft} 天` }
})

const expiryClass = computed(() => expiryState.value.cls)
const expiryBadge = computed(() => expiryState.value.badge)

// ---------------------------------------------------------------------------
// 进度条百分比与颜色
// ---------------------------------------------------------------------------

function pct(used: number, limit: number): number {
  if (limit <= 0) return 0
  return Math.min(100, Math.round((used / limit) * 100))
}

function progressColor(used: number, limit: number): string {
  if (limit <= 0) return '#67C23A'
  const ratio = used / limit
  if (ratio >= 1) return '#F56C6C'
  if (ratio >= 0.8) return '#E6A23C'
  return '#67C23A'
}

// ---------------------------------------------------------------------------
// 格式化工具
// ---------------------------------------------------------------------------

function fmtInt(n: number | null | undefined): string {
  if (n == null) return '0'
  return Math.round(n).toLocaleString('en-US')
}

function fmtLimit(limit: number): string {
  if (limit <= 0) return '未设置上限'
  return fmtInt(limit)
}

function fmtStorage(mb: number | null | undefined): string {
  if (mb == null) return '0 MB'
  if (mb >= 1024) {
    const gb = mb / 1024
    return gb >= 10 ? `${gb.toFixed(1)} GB` : `${gb.toFixed(2)} GB`
  }
  return `${fmtInt(mb)} MB`
}

function fmtStorageLimit(limitMb: number): string {
  if (limitMb <= 0) return '未设置上限'
  return fmtStorage(limitMb)
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const pad = (n: number) => n.toString().padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
</script>

<style scoped>
.settings-view {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.error-alert { margin-bottom: 0; }

.skeleton { padding: 24px; background: #fff; border-radius: 8px; }

.info-card,
.quota-card,
.contact-card {
  border-radius: 8px;
}

.info-grid {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.info-company {
  font-size: 22px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.info-code {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-top: 6px;
  font-family: 'Menlo', 'Monaco', 'Courier New', monospace;
}

.info-tags {
  display: flex;
  gap: 8px;
}

.date-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}

.date-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 4px;
}

.date-value {
  font-size: 16px;
  font-weight: 500;
}

.date-value.expired { color: #F56C6C; }
.date-value.soon { color: #E6A23C; }

.expiry-badge {
  font-size: 12px;
  font-weight: 400;
  margin-left: 6px;
}

.quota-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.quota-row {
  display: flex;
  gap: 16px;
  align-items: flex-start;
}

.quota-name {
  width: 100px;
  font-size: 14px;
  color: var(--el-text-color-primary);
  padding-top: 2px;
  flex-shrink: 0;
}

.quota-body {
  flex: 1;
  min-width: 0;
}

.quota-numbers {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin-bottom: 6px;
  font-size: 14px;
}

.quota-used {
  font-weight: 600;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.quota-sep { color: var(--el-text-color-placeholder); }

.quota-limit {
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.quota-unset {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-style: italic;
}

.concurrency-extra {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.quota-footnote {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed var(--el-border-color-lighter);
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
