<template>
  <div>
    <div class="page-header">
      <span class="page-title">维修管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增维修申请</el-button>
    </div>

    <el-row :gutter="16" class="status-stats-row">
      <el-col :xs="8" :sm="8">
        <div class="card stat-card status-stat">
          <div class="stat-value" style="color: var(--warning-color)">{{ pendingCount }}</div>
          <div class="stat-label">待处理</div>
        </div>
      </el-col>
      <el-col :xs="8" :sm="8">
        <div class="card stat-card status-stat">
          <div class="stat-value" style="color: var(--primary-color)">{{ processingCount }}</div>
          <div class="stat-label">处理中</div>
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
        <el-table-column prop="description" label="故障描述" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="repairStatusTag(row.status)">{{ repairStatusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="handler" label="处理人" width="100" />
        <el-table-column prop="repair_cost" label="维修费" width="100">
          <template #default="{ row }">¥{{ row.repair_cost || 0 }}</template>
        </el-table-column>
        <el-table-column prop="created_at" label="申请时间" width="160" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'pending' && hasPerm('repairs:update')" size="small" type="warning" link @click="handleHandle(row)">处理</el-button>
            <el-button v-if="row.status === 'processing' && hasPerm('repairs:update')" size="small" type="success" link @click="handleComplete(row)">完成</el-button>
          
            <el-button v-if="authStore.isAdmin" size="small" type="danger" link @click="handleDeleteDoc(row)">删除</el-button></template>
        </el-table-column>
              <template #empty>
          <EmptyState icon="box" title="暂无维修记录" description="提交维修申请后，记录将显示在此处" actionText="新增维修申请" @action="openDialog" />
        </template>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" title="新增维修申请" width="var(--dialog-w-md)">
      <el-form :model="form" label-width="100px">
        <el-form-item label="选择资产">
          <el-select v-model="form.asset_id" filterable placeholder="搜索资产" style="width: 100%">
            <el-option v-for="a in assets" :key="a.id" :label="`${a.asset_code} - ${a.name}`" :value="a.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="故障描述">
          <el-input v-model="form.description" type="textarea" :rows="4" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">提交</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="handleDialog" title="处理维修" width="var(--dialog-w-md)">
      <el-form :model="handleForm" label-width="100px">
        <el-form-item label="处理人">
          <el-input v-model="handleForm.handler" />
        </el-form-item>
        <el-form-item label="维修费用">
          <el-input-number v-model="handleForm.repair_cost" :min="0" :precision="2" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="handleForm.remark" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="handleDialog = false">取消</el-button>
        <el-button type="primary" @click="confirmHandle">确认</el-button>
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
const hasPerm = (p) => authStore.hasPermission(p);

const list = ref([]);
const pendingCount = computed(() => list.value.filter(r => r.status === 'pending').length);
const processingCount = computed(() => list.value.filter(r => r.status === 'processing').length);
const completedCount = computed(() => list.value.filter(r => r.status === 'completed').length);
const loading = ref(false);
const dialogVisible = ref(false);
const handleDialog = ref(false);
const currentItem = ref(null);
const assets = ref([]);
const form = reactive({ asset_id: null, description: '' });
const handleForm = reactive({ handler: '', repair_cost: 0, remark: '' });

const loadData = async () => {
  loading.value = true;
  try { list.value = await api.get('/business/repairs'); } finally { loading.value = false; }
};

const loadAssets = async () => {
  try {
    const res = await api.get('/assets', { params: { page: 1, page_size: 500 } });
    assets.value = res.list;
  } catch {}
};

const openDialog = () => {
  Object.assign(form, { asset_id: null, description: '' });
  dialogVisible.value = true;
};

const handleSubmit = async () => {
  try {
    await api.post('/business/repairs', form);
    ElMessage.success('提交成功');
    dialogVisible.value = false;
    loadData();
  } catch {}
};

const handleHandle = (row) => {
  currentItem.value = row;
  Object.assign(handleForm, { handler: '', repair_cost: 0, remark: '' });
  handleDialog.value = true;
};

const confirmHandle = async () => {
  try {
    await api.put(`/business/repairs/${currentItem.value.id}/handle`, handleForm);
    ElMessage.success('已处理');
    handleDialog.value = false;
    loadData();
  } catch {}
};

const handleComplete = async (row) => {
  try {
    await ElMessageBox.confirm('确定维修完成？完成后将更新资产状态。', '完成维修', { type: 'warning', confirmButtonText: '完成' });
    await api.put(`/business/repairs/${row.id}/complete`, { asset_id: row.asset_id });
    ElMessage.success('已完成');
    loadData();
  } catch {}
};

const repairStatusText = (s) => ({ pending: '待处理', processing: '处理中', completed: '已完成' }[s] || s);
const repairStatusTag = (s) => ({ pending: 'warning', processing: 'primary', completed: 'success' }[s] || '');

onMounted(() => { loadData(); loadAssets(); });

// ===== 单据删除入口：测试/误建单据可在图形界面直接清除 =====
const handleDeleteDoc = async (row: any) => {
  try {
    await ElMessageBox.confirm('确定删除该记录？此操作不可恢复。', '删除记录', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/business/repairs/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};
</script>
