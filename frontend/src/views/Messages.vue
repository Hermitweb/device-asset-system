<template>
  <div>
    <div class="page-header">
      <span class="page-title">消息中心</span>
      <div>
        <el-button @click="loadData"><el-icon><Refresh /></el-icon> 刷新</el-button>
        <el-button type="primary" @click="readAll">全部标记已读</el-button>
      </div>
    </div>

    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.is_read ? 'info' : 'danger'" size="small">
              {{ row.is_read ? '已读' : '未读' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="type" label="类型" width="120" />
        <el-table-column prop="title" label="标题" width="200" />
        <el-table-column prop="content" label="内容" />
        <el-table-column prop="created_at" label="时间" width="180" />
        <el-table-column label="操作" width="160">
          <template #default="{ row }">
            <el-button v-if="!row.is_read" size="small" type="primary" link @click="markRead(row)">标记已读</el-button>
            <el-button v-else-if="isAdmin" size="small" type="warning" link @click="markUnread(row)">标记未读</el-button>
            <el-button v-if="isAdmin" size="small" type="danger" link @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <EmptyState icon="chat" title="暂无消息" description="系统通知与预警会显示在这里，有新消息时会自动提醒您" />
        </template>
      </el-table>
      <div style="margin-top:var(--spacing-sm); color: var(--text-secondary)">
        共 {{ list.length }} 条，未读 {{ unread }} 条
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';
import { useAuthStore } from '../stores/auth';
import EmptyState from '../components/EmptyState.vue';

const authStore = useAuthStore();
const isAdmin = computed(() => authStore.isAdmin);
const list = ref<any[]>([]);
const loading = ref(false);
const unread = computed(() => list.value.filter((n) => !n.is_read).length);

const loadData = async () => {
  loading.value = true;
  try {
    const data = await api.get('/messages');
    list.value = data?.list || [];
  } finally {
    loading.value = false;
  }
};

const markRead = async (row: any) => {
  await api.put(`/messages/${row.id}/read`);
  row.is_read = 1;
  ElMessage.success('已标记已读');
};

const markUnread = async (row: any) => {
  await api.put(`/messages/${row.id}/unread`);
  row.is_read = 0;
  ElMessage.success('已标记未读');
};

const readAll = async () => {
  if (!unread.value) {
    ElMessage.info('当前没有未读消息');
    return;
  }
  await api.put('/messages/read-all');
  ElMessage.success('全部已标记已读');
  loadData();
};

const remove = async (row: any) => {
  try {
    await ElMessageBox.confirm('确定删除这条消息？此操作不可恢复。', '删除消息', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/messages/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};

onMounted(loadData);
</script>
