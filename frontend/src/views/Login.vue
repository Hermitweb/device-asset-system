<template>
  <div class="login-container">
    <div class="login-box">
      <!-- 左侧品牌区：渐变背景 + Logo + 系统名，把原本浪费的横向空间转化为品牌表达 -->
      <div class="login-brand">
        <div class="brand-mark">
          <img v-if="systemConfig.system_logo" :src="systemConfig.system_logo" class="brand-logo" />
          <el-icon v-else :size="44"><Monitor /></el-icon>
        </div>
        <h1 class="brand-title">{{ systemConfig.system_name }}</h1>
        <p class="brand-subtitle">Device Asset Management System</p>
        <div class="brand-slogan">让每一台资产都清晰可见、可控可溯</div>
        <div class="brand-footer">© 2026 Asset Management</div>
      </div>
      <!-- 右侧表单区 -->
      <div class="login-panel">
        <div class="panel-header">
          <h2>欢迎登录</h2>
          <p>请输入您的账号信息以继续</p>
        </div>
        <el-form :model="form" :rules="rules" ref="formRef" @submit.prevent="handleLogin" class="login-form">
          <el-form-item prop="username">
            <el-input v-model="form.username" placeholder="用户名" size="large" :prefix-icon="User" />
          </el-form-item>
          <el-form-item prop="password">
            <el-input v-model="form.password" type="password" placeholder="密码" size="large" :prefix-icon="Lock" show-password @keyup.enter="handleLogin" />
          </el-form-item>
          <el-button type="primary" size="large" class="login-btn" :loading="loading" @click="handleLogin">登 录</el-button>
        </el-form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { User, Lock, Monitor } from '@element-plus/icons-vue';
import api from '../api';
import { useAuthStore } from '../stores/auth';
import type { SystemConfig } from '../types';

const router = useRouter();
const authStore = useAuthStore();
const formRef = ref<ReturnType<typeof import('element-plus').elForm> | null>(null);
const loading = ref(false);

const defaultConfig: SystemConfig = { system_name: '设备资产管理系统', system_logo: '' };
const systemConfig = reactive<SystemConfig>({ ...defaultConfig });

const loadSystemConfig = async () => {
  try {
    const stored = localStorage.getItem('system_config');
    if (stored) {
      Object.assign(systemConfig, JSON.parse(stored));
    }
    const cfg = await api.get('/settings/config');
    Object.assign(systemConfig, cfg);
    localStorage.setItem('system_config', JSON.stringify(systemConfig));
    document.title = systemConfig.system_name || '设备资产管理系统';
  } catch (e) {
    console.error('Failed to load system config', e);
  }
};

onMounted(() => {
  loadSystemConfig();
});

const form = reactive({
  username: 'admin',
  password: ''
});

const rules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
};

const handleLogin = async () => {
  if (!formRef.value) return;
  await formRef.value.validate(async (valid) => {
    if (!valid) return;
    loading.value = true;
    try {
      // 令牌由后端通过 HttpOnly Cookie 下发，前端不接触、不存储令牌
      await authStore.login(form.username, form.password);
      if (authStore.forcePwdChange) {
        ElMessage.warning('检测到您正在使用初始默认密码，请立即修改密码');
        router.push('/settings?tab=password');
        return;
      }
      ElMessage.success('登录成功');
      router.push('/');
    } catch (e) {
      // 错误已由拦截器统一处理（含 401 刷新/跳转）
    } finally {
      loading.value = false;
    }
  });
};
</script>

<style scoped>
.login-container {
  height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: var(--spacing-lg);
}
.login-box {
  display: flex;
  width: 880px;
  max-width: 100%;
  min-height: 480px;
  background: var(--color-white);
  border-radius: 16px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.25);
  overflow: hidden;
}
/* 左侧品牌区：与背景同系渐变，形成完整品牌闭环 */
.login-brand {
  width: 42%;
  padding: var(--spacing-xxl);
  background: linear-gradient(160deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  position: relative;
}
.brand-mark {
  width: 72px;
  height: 72px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: var(--spacing-xl);
  color: #fff;
}
.brand-logo {
  max-width: 52px;
  max-height: 52px;
  object-fit: contain;
}
.brand-title {
  margin: 0;
  font-size: 24px;
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-heading);
  color: #fff;
}
.brand-subtitle {
  margin: var(--spacing-xs) 0 0;
  font-size: var(--font-size-sm);
  letter-spacing: 0.5px;
  color: rgba(255, 255, 255, 0.8);
}
.brand-slogan {
  margin-top: var(--spacing-xl);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-lg);
  color: rgba(255, 255, 255, 0.9);
}
.brand-footer {
  margin-top: auto;
  font-size: var(--font-size-xs);
  color: rgba(255, 255, 255, 0.6);
}
/* 右侧表单区 */
.login-panel {
  width: 58%;
  padding: var(--spacing-xxl);
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.panel-header h2 {
  margin: 0;
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-semibold);
  color: var(--text-primary);
}
.panel-header p {
  margin: var(--spacing-xs) 0 0;
  font-size: var(--font-size-base);
  color: var(--text-secondary);
}
.login-form {
  margin-top: var(--spacing-xl);
}
/* 登录按钮与品牌渐变同色，替换 Element 默认亮蓝 */
.login-btn {
  width: 100%;
  --el-button-bg-color: #667eea;
  --el-button-border-color: #667eea;
  --el-button-hover-bg-color: #5b6fc4;
  --el-button-hover-border-color: #5b6fc4;
  --el-button-active-bg-color: #764ba2;
  --el-button-active-border-color: #764ba2;
  letter-spacing: 4px;
}
/* 平板：品牌区收窄 */
@media (max-width: 900px) {
  .login-box { width: 720px; }
  .login-brand { width: 38%; padding: var(--spacing-xl); }
  .login-panel { width: 62%; padding: var(--spacing-xl); }
}
/* 手机：隐藏品牌区，仅保留表单卡 */
@media (max-width: 640px) {
  .login-box { width: 100%; min-height: auto; }
  .login-brand { display: none; }
  .login-panel { width: 100%; padding: var(--spacing-xl) var(--spacing-lg); }
}
</style>































