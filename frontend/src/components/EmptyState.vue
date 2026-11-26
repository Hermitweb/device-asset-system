<template>
  <div class="empty-state">
    <div class="empty-icon">
      <el-icon :size="48"><component :is="iconComponent" /></el-icon>
    </div>
    <div class="empty-title">{{ title }}</div>
    <div v-if="description" class="empty-desc">{{ description }}</div>
    <el-button v-if="actionText" type="primary" size="default" class="empty-action" @click="$emit('action')">
      {{ actionText }}
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Box, Document, ChatDotRound, Refresh, TrendCharts } from '@element-plus/icons-vue';

const props = withDefaults(defineProps<{
  title?: string;
  description?: string;
  actionText?: string;
  icon?: string;
}>(), {
  title: '暂无数据',
  description: '',
  actionText: '',
  icon: 'box'
});

defineEmits(['action']);

const iconComponent = computed(() => {
  const map = { box: Box, document: Document, chat: ChatDotRound, refresh: Refresh, chart: TrendCharts };
  return map[props.icon] || Box;
});
</script>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-xl) var(--spacing-lg);
  text-align: center;
}
.empty-icon {
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background: var(--bg-color-base);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-placeholder);
  margin-bottom: var(--spacing-md);
}
.empty-title {
  font-size: var(--font-size-md);
  color: var(--text-regular);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-heading);
}
.empty-desc {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
  margin-top: var(--spacing-xs);
  line-height: var(--line-height-base);
}
.empty-action {
  margin-top: var(--spacing-md);
}
</style>
