<template>
  <div>
    <div class="page-header">
      <span class="page-title">回收站</span>
      <div>
        <el-button @click="loadData"><el-icon><Refresh /></el-icon> 刷新</el-button>
        <el-button type="danger" @click="emptyTrash">
          <el-icon><Delete /></el-icon> 清空回收站
        </el-button>
      </div>
    </div>

    <el-alert type="info" :closable="false" show-icon style="margin-bottom:var(--spacing-sm)">
      删除资产默认是软删除，记录仍保留在数据库中。这里可以恢复误删资产，或彻底物理删除以让
      仪表盘、报表、系统设置、系统监控的统计口径完全一致。
    </el-alert>

    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="asset_code" label="资产编码" width="160" />
        <el-table-column prop="name" label="资产名称" />
        <el-table-column prop="category_name" label="类别" width="140" />
        <el-table-column prop="department_name" label="部门" width="140" />
        <el-table-column prop="deleted_at" label="删除时间" width="180" />
        <el-table-column label="操作" width="180">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="restore(row)">恢复</el-button>
            <el-button size="small" type="danger" link @click="purge(row)">彻底删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <EmptyState icon="document" title="回收站是空的" description="删除的资产会保留为软删除记录，可随时在此恢复" />
        </template>
      </el-table>
      <div style="margin-top:var(--spacing-sm); color: var(--text-secondary)">共 {{ list.length }} 条软删除记录</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';
import EmptyState from '../components/EmptyState.vue';

const list = ref<any[]>([]);
const loading = ref(false);

const loadData = async () => {
  loading.value = true;
  try {
    const data = await api.get('/assets/trash');
    list.value = data?.list || [];
  } finally {
    loading.value = false;
  }
};

const restore = async (row: any) => {
  await api.post(`/assets/trash/${row.id}/restore`);
  ElMessage.success('已恢复到资产列表');
  loadData();
};

const purge = async (row: any) => {
  try {
    await ElMessageBox.confirm(`确定彻底删除「${row.name || row.asset_code}」？将永久删除且无法恢复。`, '彻底删除', { type: 'error', confirmButtonText: '彻底删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/assets/trash/${row.id}`);
    ElMessage.success('已彻底删除');
    loadData();
  } catch {}
};

const emptyTrash = async () => {
  if (!list.value.length) {
    ElMessage.info('回收站当前为空');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定清空回收站中的 ${list.value.length} 条记录？将永久删除且无法恢复。`, '清空回收站', { type: 'error', confirmButtonText: '清空', confirmButtonClass: 'el-button--danger' });
    const res = await api.delete('/assets/trash');
    ElMessage.success(`已彻底删除 ${res?.deleted ?? list.value.length} 条记录`);
    loadData();
  } catch {}
};

onMounted(loadData);
</script>
