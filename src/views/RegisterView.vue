<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import * as authApi from '@/api/auth'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()

const formRef = ref<FormInstance>()
const loading = ref(false)

const name = ref('')
const phone = ref('')
const password = ref('')
const company_name = ref('')
const email = ref('')

const rules: FormRules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 8, max: 72, message: '密码长度 8-72 位', trigger: 'blur' },
  ],
  company_name: [{ required: true, message: '请输入公司名称', trigger: 'blur' }],
  email: [
    {
      type: 'email',
      message: '邮箱格式不正确',
      trigger: 'blur',
    },
  ],
}

async function handleSubmit() {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    loading.value = true
    try {
      const payload = await authApi.register({
        name: name.value,
        phone: phone.value,
        password: password.value,
        company_name: company_name.value,
        ...(email.value ? { email: email.value } : {}),
      })
      auth.setToken(payload)
      await auth.me()
      ElMessage.success('注册成功，欢迎使用！')
      router.replace('/')
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message || '注册失败'
      ElMessage.error(msg)
    } finally {
      loading.value = false
    }
  })
}
</script>

<template>
  <div class="page-bg">
    <div class="register-box">
      <h2 class="title">创建账号</h2>
      <el-form
        ref="formRef"
        :model="{ name, phone, password, company_name, email }"
        :rules="rules"
        label-width="80px"
        size="large"
        @submit.prevent="handleSubmit"
      >
        <el-form-item label="姓名" prop="name">
          <el-input v-model="name" placeholder="真实姓名" />
        </el-form-item>
        <el-form-item label="手机号" prop="phone">
          <el-input v-model="phone" placeholder="11 位手机号" maxlength="11" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input
            v-model="password"
            type="password"
            placeholder="至少 8 位"
            show-password
          />
        </el-form-item>
        <el-form-item label="公司" prop="company_name">
          <el-input v-model="company_name" placeholder="公司 / 企业名称" />
        </el-form-item>
        <el-form-item label="邮箱" prop="email">
          <el-input v-model="email" placeholder="选填" />
        </el-form-item>
        <el-form-item label-width="0">
          <el-button
            type="primary"
            :loading="loading"
            class="submit-btn"
            @click="handleSubmit"
          >
            注册
          </el-button>
        </el-form-item>
        <div class="links">
          已有账号？<router-link to="/login">立即登录</router-link>
        </div>
      </el-form>
    </div>
  </div>
</template>

<style scoped>
.page-bg {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
.register-box {
  width: 480px;
  padding: 40px 32px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);
}
.title {
  text-align: center;
  margin: 0 0 28px;
  font-size: 22px;
  font-weight: 600;
  color: #303133;
}
.submit-btn {
  width: 100%;
}
.links {
  text-align: center;
  color: #909399;
  font-size: 14px;
}
.links a {
  color: #409eff;
  text-decoration: none;
}
.links a:hover {
  text-decoration: underline;
}
</style>
