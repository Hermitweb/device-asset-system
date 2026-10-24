<template>
  <router-view />
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useAuthStore } from './stores/auth';

const authStore = useAuthStore();

// 应用启动时尝试用 HttpOnly Cookie 恢复会话；失败静默忽略（进入登录页）
onMounted(() => {
  authStore.fetchUser().catch(() => {});
});
</script>
