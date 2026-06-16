<template>
  <div class="login-container">
    <div class="login-box">
      <div class="login-header">
        <img v-if="systemConfig.system_logo" :src="systemConfig.system_logo" class="login-logo" />
        <h2>{{ systemConfig.system_name }}</h2>
        <p class="subtitle">Device Asset Management System</p>
      </div>
      <el-form :model="form" :rules="rules" ref="formRef" @submit.prevent="handleLogin" class="login-form">
        <el-form-item prop="username">
          <el-input v-model="form.username" placeholder="用户名" size="large" :prefix-icon="User" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input v-model="form.password" type="password" placeholder="密码" size="large" :prefix-icon="Lock" show-password />
        </el-form-item>
        <el-button type="primary" size="large" style="width: 100%" :loading="loading" @click="handleLogin">登录</el-button>
      </el-form>
      <div class="login-tip">
        默认账号: admin / admin123
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { User, Lock } from '@element-plus/icons-vue';
import api from '../api';

const router = useRouter();
const formRef = ref(null);
const loading = ref(false);

const defaultConfig = { system_name: '设备资产管理系统', system_logo: '' };
const systemConfig = reactive({ ...defaultConfig });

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
  password: 'admin123'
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
      const res = await api.post('/auth/login', form);
      localStorage.setItem('token', res.token);
      localStorage.setItem('user', JSON.stringify(res.user));
      try {
        const perms = await api.get('/permissions/user-permissions');
        const userData = JSON.parse(localStorage.getItem('user') || '{}');
        userData.permissions = perms.permissions;
        userData.role_name = perms.role_name;
        localStorage.setItem('user', JSON.stringify(userData));
      } catch {}
      ElMessage.success('登录成功');
      router.push('/');
    } catch (e) {
      // error handled by interceptor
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
}
.login-box {
  background: #fff;
  padding: 40px;
  border-radius: 12px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
  width: 400px;
}
.login-header {
  text-align: center;
  margin-bottom: 30px;
}
.login-logo {
  height: 60px;
  margin-bottom: 10px;
  object-fit: contain;
}
.login-header h2 {
  margin: 0 0 5px;
  color: #303133;
  font-size: 24px;
}
.subtitle {
  color: #909399;
  font-size: 12px;
  margin: 0;
}
.login-form {
  margin-top: 20px;
}
.login-tip {
  text-align: center;
  margin-top: 20px;
  color: #909399;
  font-size: 12px;
}
</style>
