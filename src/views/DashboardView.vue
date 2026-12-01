<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'
import { computed } from 'vue'

const auth = useAuthStore()

const roleLabel = computed(() => {
  const map: Record<string, string> = {
    owner: '企业所有者',
    admin: '管理员',
    accountant: '会计',
    reviewer: '审核员',
    viewer: '只读',
  }
  return map[auth.role ?? ''] || auth.role || '-'
})
</script>

<template>
  <div class="dashboard">
    <el-row :gutter="20">
      <el-col :span="12">
        <el-card shadow="hover">
          <template #header><span>当前企业</span></template>
          <el-descriptions :column="1" border>
            <el-descriptions-item label="企业名称">
              {{ auth.tenant?.name || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="企业简称">
              {{ auth.tenant?.short_name || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="企业编码">
              {{ auth.tenant?.code || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="套餐">
              {{ auth.tenant?.plan_code || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="到期时间">
              {{ auth.tenant?.plan_expires_at || '永久' }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card shadow="hover">
          <template #header><span>我的信息</span></template>
          <el-descriptions :column="1" border>
            <el-descriptions-item label="姓名">
              {{ auth.user?.name || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="手机号">
              {{ auth.user?.phone || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="邮箱">
              {{ auth.user?.email || '-' }}
            </el-descriptions-item>
            <el-descriptions-item label="当前角色">
              {{ roleLabel }}
            </el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.dashboard { padding: 4px; }
</style>
