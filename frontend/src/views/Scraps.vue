<template>
  <div>
    <div class="page-header">
      <span class="page-title">报废管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增报废申请</el-button>
    </div>

    <el-row :gutter="16" class="status-stats-row">
      <el-col :xs="8" :sm="8">
        <div class="card stat-card status-stat">
          <div class="stat-value" style="color: var(--warning-color)">{{ pendingCount }}</div>
          <div class="stat-label">待审批</div>
        </div>
      </el-col>
      <el-col :xs="8" :sm="8">
        <div class="card stat-card status-stat">
          <div class="stat-value" style="color: var(--primary-color)">{{ approvedCount }}</div>
          <div class="stat-label">已通过</div>
        </div>
      </el-col>
      <el-col :xs="8" :sm="8">
        <div class="card stat-card status-stat">
          <div class="stat-value" style="color: var(--success-color)">{{ completedCount }}</div>
          <div class="stat-label">已完成</div>
        </div>
      </el-col>
    </el-row>
    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="asset_code" label="资产编码" width="110" />
        <el-table-column prop="asset_name" label="资产名称" show-overflow-tooltip min-width="150" />
        <el-table-column prop="reason" label="报废原因" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="scrapStatusTag(row.status)">{{ scrapStatusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="applicant" label="申请人" width="100" />
        <el-table-column prop="applied_at" label="申请时间" width="160" />
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'pending'" size="small" type="danger" link @click="handleApprove(row)">审批</el-button>
          
            <el-button v-if="authStore.isAdmin" size="small" type="danger" link @click="handleDeleteDoc(row)">删除</el-button></template>
        </el-table-column>
              <template #empty>
          <EmptyState icon="box" title="暂无报废记录" description="提交报废申请后，记录将显示在此处" actionText="新增报废申请" @action="openDialog" />
        </template>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" title="新增报废申请" width="var(--dialog-w-md)">
      <el-form :model="form" label-width="100px">
        <el-form-item label="选择资产">
          <el-select v-model="form.asset_id" filterable placeholder="搜索资产" style="width: 100%">
            <el-option v-for="a in assets" :key="a.id" :label="`${a.asset_code} - ${a.name}`" :value="a.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="报废原因">
          <el-input v-model="form.reason" type="textarea" :rows="4" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">提交</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';
import EmptyState from '../components/EmptyState.vue';
import { useAuthStore } from '../stores/auth';
const authStore = useAuthStore();

const list = ref([]);
const pendingCount = computed(() => list.value.filter(r => r.status === 'pending').length);
const approvedCount = computed(() => list.value.filter(r => r.status === 'approved').length);
const completedCount = computed(() => list.value.filter(r => r.status === 'completed').length);
const loading = ref(false);
const dialogVisible = ref(false);
const assets = ref([]);
const form = reactive({ asset_id: null, reason: '' });

const loadData = async () => {
  loading.value = true;
  try { list.value = await api.get('/business/scraps'); } finally { loading.value = false; }
};

const loadAssets = async () => {
  try {
    const res = await api.get('/assets', { params: { page: 1, page_size: 500 } });
    assets.value = res.list;
  } catch {}
};

const openDialog = () => {
  Object.assign(form, { asset_id: null, reason: '' });
  dialogVisible.value = true;
};

const handleSubmit = async () => {
  try {
    await api.post('/business/scraps', form);
    ElMessage.success('提交成功');
    dialogVisible.value = false;
    loadData();
  } catch {}
};

const handleApprove = async (row) => {
  try {
    await ElMessageBox.confirm(`确定审批报废资产「${row.asset_name}」？审批通过后将更新资产状态。`, '审批报废', { type: 'warning', confirmButtonText: '通过' });
    await api.put(`/business/scraps/${row.id}/approve`);
    ElMessage.success('审批成功，资产已标记为报废');
    loadData();
  } catch {}
};

const scrapStatusText = (s) => ({ pending: '待审批', approved: '已审批', completed: '已完成' }[s] || s);
const scrapStatusTag = (s) => ({ pending: 'warning', approved: 'danger', completed: 'info' }[s] || '');

onMounted(() => { loadData(); loadAssets(); });

// ===== 单据删除入口：测试/误建单据可在图形界面直接清除 =====
const handleDeleteDoc = async (row: any) => {
  try {
    await ElMessageBox.confirm('确定删除该记录？此操作不可恢复。', '删除记录', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/business/scraps/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};
</script>
