<template>
  <!-- 全局中文语言包：让分页、空态、确认框等 Element Plus 内置文案与系统保持一致 -->
  <el-config-provider :locale="zhCn">
    <router-view />
  </el-config-provider>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { ElConfigProvider } from 'element-plus';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import { useAuthStore } from './stores/auth';

const authStore = useAuthStore();

// 应用启动时尝试用 HttpOnly Cookie 恢复会话；失败静默忽略（进入登录页）
onMounted(() => {
  authStore.fetchUser().catch(() => {});
});
</script>
