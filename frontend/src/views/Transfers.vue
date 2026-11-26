<template>
  <div>
    <div class="page-header">
      <span class="page-title">调拨管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增调拨申请</el-button>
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
          <div class="stat-label">待完成</div>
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
        <el-table-column prop="from_dept_name" label="原部门" width="120" />
        <el-table-column prop="to_dept_name" label="目标部门" width="120" />
        <el-table-column prop="reason" label="调拨原因" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="transferStatusTag(row.status)">{{ transferStatusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="applicant" label="申请人" width="100" />
        <el-table-column prop="applied_at" label="申请时间" width="160" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'pending'" size="small" type="primary" link @click="handleApprove(row)">审批</el-button>
            <el-button v-if="row.status === 'approved'" size="small" type="success" link @click="handleComplete(row)">完成</el-button>
          
            <el-button v-if="authStore.isAdmin" size="small" type="danger" link @click="handleDeleteDoc(row)">删除</el-button></template>
        </el-table-column>
              <template #empty>
          <EmptyState icon="box" title="暂无调拨记录" description="创建调拨申请后，记录将显示在此处" actionText="新增调拨申请" @action="openDialog" />
        </template>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" title="新增调拨申请" width="var(--dialog-w-md)">
      <el-form :model="form" label-width="100px">
        <el-form-item label="选择资产">
          <el-select v-model="form.asset_id" filterable placeholder="搜索资产" style="width: 100%">
            <el-option v-for="a in assets" :key="a.id" :label="`${a.asset_code} - ${a.name}`" :value="a.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="原部门">
          <el-select v-model="form.from_department_id" placeholder="请选择" filterable style="width: 100%">
            <el-option v-for="d in departments" :key="d.id" :label="d.name" :value="d.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="目标部门">
          <el-select v-model="form.to_department_id" placeholder="请选择" filterable style="width: 100%">
            <el-option v-for="d in departments" :key="d.id" :label="d.name" :value="d.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="调拨原因">
          <el-input v-model="form.reason" type="textarea" :rows="3" />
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
const departments = ref([]);
const form = reactive({
  asset_id: null,
  from_department_id: null,
  to_department_id: null,
  reason: ''
});

const loadData = async () => {
  loading.value = true;
  try {
    list.value = await api.get('/business/transfers');
  } catch (e) {
    console.error('loadData error:', e?.response?.config?.url, e?.response?.status, e?.response?.data);
  } finally {
    loading.value = false;
  }
};

const loadDict = async () => {
  try {
    const [a, d] = await Promise.all([api.get('/assets', { params: { page: 1, page_size: 500 } }), api.get('/departments')]);
    assets.value = a.list;
    departments.value = d;
  } catch (e) {
    console.error('loadDict error:', e?.response?.config?.url, e?.response?.status, e?.response?.data);
  }
};

const openDialog = () => {
  Object.assign(form, { asset_id: null, from_department_id: null, to_department_id: null, reason: '' });
  dialogVisible.value = true;
};

const handleSubmit = async () => {
  try {
    await api.post('/business/transfers', form);
    ElMessage.success('提交成功');
    dialogVisible.value = false;
    loadData();
  } catch {}
};

const handleApprove = async (row) => {
  try {
    await ElMessageBox.confirm('确定审批通过？通过后资产将进入调拨流程。', '审批调拨', { type: 'warning', confirmButtonText: '通过' });
    await api.put(`/business/transfers/${row.id}/approve`);
    ElMessage.success('审批成功');
    loadData();
  } catch {}
};

const handleComplete = async (row) => {
  try {
    await ElMessageBox.confirm('确认完成调拨？系统将自动更新资产归属。', '完成调拨', { type: 'warning', confirmButtonText: '完成' });
    await api.put(`/business/transfers/${row.id}/complete`);
    ElMessage.success('调拨完成');
    loadData();
  } catch {}
};

const transferStatusText = (s) => ({ pending: '待审批', approved: '已审批', completed: '已完成' }[s] || s);
const transferStatusTag = (s) => ({ pending: 'warning', approved: 'primary', completed: 'success' }[s] || '');

onMounted(() => { loadData(); loadDict(); });

// ===== 单据删除入口：测试/误建单据可在图形界面直接清除 =====
const handleDeleteDoc = async (row: any) => {
  try {
    await ElMessageBox.confirm('确定删除该记录？此操作不可恢复。', '删除记录', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/business/transfers/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};
</script>
