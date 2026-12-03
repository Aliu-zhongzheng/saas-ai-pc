<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Menu as IconMenu,
  User as IconUser,
  SwitchButton as IconSwitch,
  Close as IconLogout,
  Shop as IconShop,
  Document as IconDocument,
  Reading as IconReading,
  DataLine as IconDataLine,
  Setting as IconSetting,
} from '@element-plus/icons-vue'
import { useAuthStore } from '@/stores/auth'
import { canForRole } from '@/constants/permissions'
import PlanExpiryBanner from '@/components/PlanExpiryBanner.vue'
import { errorText } from '@/utils/errorText'

const auth = useAuthStore()
const router = useRouter()

const activeMenu = computed(() => router.currentRoute.value.path)

interface NavItem {
  path: string
  title: string
  icon: typeof IconMenu
  permission: string | null
}

const NAV: NavItem[] = [
  { path: '/dashboard', title: '工作台', icon: IconMenu, permission: null },
  { path: '/clients', title: '客户台账', icon: IconShop, permission: 'client.view' },
  { path: '/documents', title: '单据管理', icon: IconDocument, permission: 'document.view' },
  { path: '/kb', title: '知识库', icon: IconReading, permission: 'kb.view' },
  { path: '/usage', title: '用量统计', icon: IconDataLine, permission: 'usage.view' },
  { path: '/settings', title: '租户与额度', icon: IconSetting, permission: 'tenant.view' },
]

// Depends on auth.member?.role directly — Pinia state is reactive, so the
// menu recomputes automatically once me() populates the member. Before
// me() runs auth.member is null → role falls back to 'viewer' (zero perms).
const visibleNav = computed(() => {
  const role = auth.member?.role ?? 'viewer'
  return NAV.filter((n) => n.permission === null || canForRole(role, n.permission))
})

onMounted(async () => {
  try {
    await auth.me()
    // fire-and-forget：租户列表不阻塞首屏；me() 已让权限就绪
    void auth.fetchTenants().catch((err: unknown) => {
      const msg = errorText(err, '加载企业列表失败')
      ElMessage.warning(msg)
    })
  } catch {
    // HTTP interceptor handles 401 -> redirect
  }
})

async function handleSwitchTenant(tenantId: number) {
  try {
    await ElMessageBox.confirm('切换企业将重新加载页面，确定继续？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await auth.switchTenant(tenantId)
  } catch {
    // cancelled
  }
}

async function handleLogout() {
  try {
    await ElMessageBox.confirm('确定要退出登录吗？', '提示', {
      confirmButtonText: '退出',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await auth.logout()
  } catch {
    // cancelled
  }
}

function tenantLabel(t: { name: string; short_name?: string | null }) {
  return t.short_name || t.name
}
</script>

<template>
  <el-container class="main-layout">
    <el-aside width="220px" class="sidebar">
      <div class="logo"><span>SAAS·AI</span></div>
      <el-menu
        :default-active="activeMenu"
        router
        background-color="#001529"
        text-color="#b4bccc"
        active-text-color="#ffffff"
        class="nav-menu"
      >
        <el-menu-item
          v-for="item in visibleNav"
          :key="item.path"
          :index="item.path"
        >
          <el-icon><component :is="item.icon" /></el-icon>
          <span>{{ item.title }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="header">
        <div class="header-left">
          <span class="tenant-name">{{ auth.tenant?.name || '加载中...' }}</span>
        </div>
        <div class="header-right">
          <el-dropdown v-if="auth.tenants.length > 1" @command="handleSwitchTenant">
            <span class="header-action">
              <el-icon><IconSwitch /></el-icon>切换企业
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="t in auth.tenants"
                  :key="t.id"
                  :command="t.id"
                  :class="{ active: auth.tenant?.id === t.id }"
                >{{ tenantLabel(t) }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-dropdown>
            <span class="header-action">
              <el-icon><IconUser /></el-icon>
              {{ auth.user?.name || '用户' }}
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="handleLogout">
                  <el-icon><IconLogout /></el-icon>退出登录
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <el-main class="main-content">
        <PlanExpiryBanner class="expiry-banner" />
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.main-layout { height: 100vh; }
.sidebar { background-color: #001529; display: flex; flex-direction: column; }
.logo {
  height: 60px; display: flex; align-items: center; justify-content: center;
  color: #fff; font-size: 18px; font-weight: 600; letter-spacing: 2px;
  border-bottom: 1px solid rgba(255,255,255,0.08);
}
.nav-menu { flex: 1; border-right: none; }
.header {
  background: #fff; border-bottom: 1px solid #eee;
  display: flex; align-items: center; justify-content: space-between; padding: 0 24px;
}
.header-left { display: flex; align-items: center; }
.tenant-name { font-size: 16px; font-weight: 500; }
.header-right { display: flex; align-items: center; gap: 24px; }
.header-action {
  display: inline-flex; align-items: center; gap: 6px; cursor: pointer;
  color: #606266; font-size: 14px;
}
.header-action:hover { color: #409eff; }
.main-content { background: #f5f7fa; padding: 24px; overflow-y: auto; }
</style>
