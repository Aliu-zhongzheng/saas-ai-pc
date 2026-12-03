<script setup lang="ts">
import { computed } from 'vue'
import { ElAlert, ElMessageBox } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { SERVICE_CONTACT } from '@/constants/contact'

const auth = useAuthStore()

type BannerState = 'expired' | 'warning' | null

const DAYS_MS = 24 * 60 * 60 * 1000

/** Parse "YYYY-MM-DD" safely into a local Date at midnight. */
function parseLocalDay(value: string): Date | null {
  const m = value.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const [, y, mo, d] = m
  const dt = new Date(Number(y), Number(mo) - 1, Number(d))
  if (Number.isNaN(dt.getTime())) return null
  return dt
}

const banner = computed<BannerState>(() => {
  const raw = auth.tenant?.plan_expires_at
  if (!raw) return null

  const expireDay = parseLocalDay(raw)
  if (!expireDay) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  // 到期日次日 0 点起算过期（与后端 endOfDay 口径一致）
  if (today.getTime() > expireDay.getTime()) return 'expired'

  const remainDays = Math.round((expireDay.getTime() - today.getTime()) / DAYS_MS)
  if (remainDays <= 7) return 'warning'

  return null
})

const expireLabel = computed(() => {
  const raw = auth.tenant?.plan_expires_at
  return raw ? raw.slice(0, 10) : ''
})

const remainDays = computed(() => {
  const raw = auth.tenant?.plan_expires_at
  if (!raw) return 0
  const expireDay = parseLocalDay(raw)
  if (!expireDay) return 0
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((expireDay.getTime() - today.getTime()) / DAYS_MS)
})

async function handleContact() {
  await ElMessageBox.alert(SERVICE_CONTACT, '联系开通', {
    confirmButtonText: '好的',
    type: 'info',
  })
}
</script>

<template>
  <el-alert
    v-if="banner === 'expired'"
    type="error"
    :closable="false"
    show-icon
    title="试用已到期｜当前为只读模式"
  >
    <template #default>
      <div class="banner-body">
        <div>
          到期日 {{ expireLabel }}。你仍可查看与导出全部数据；上传、解析、复核、以及客户与知识库的修改已暂停。
        </div>
        <el-button type="primary" size="small" @click="handleContact">联系开通</el-button>
      </div>
    </template>
  </el-alert>

  <el-alert
    v-else-if="banner === 'warning'"
    type="warning"
    closable
    show-icon
    :title="remainDays === 0 ? `试用今天到期（${expireLabel}）` : `试用将于 ${remainDays} 天后到期（${expireLabel}）`"
  >
    <template #default>
      <div class="banner-body">
        <div>到期后进入只读模式，数据仍可查询与导出。</div>
        <el-button type="warning" size="small" plain @click="handleContact">联系开通</el-button>
      </div>
    </template>
  </el-alert>
</template>

<style scoped>
.banner-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
@media (max-width: 829px) {
  .banner-body {
    flex-wrap: nowrap;
  }
}
</style>
