<script setup lang="ts">
import { ElMessage } from 'element-plus'
import type { ApiError } from '@/api/http'

// Global error handler — catches HTTP errors bubbling up from anywhere
window.addEventListener('unhandledrejection', (e) => {
  const err = e.reason as ApiError | undefined
  if (err && typeof err === 'object' && 'code' in err && 'message' in err) {
    // 401 / 10002 is handled by interceptor -> redirect. Don't double-prompt.
    if (err.code !== 10002 && err.code !== 401) {
      ElMessage.error(err.message || '请求失败')
    }
  }
})
</script>

<template>
  <router-view />
</template>

<style>
/* Global resets — placed here (not scoped) so they apply everywhere. */
html,
body,
#app {
  height: 100%;
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto,
    'PingFang SC', 'Microsoft YaHei', sans-serif;
}

body {
  background: #f5f7fa;
  color: #303133;
}
</style>
