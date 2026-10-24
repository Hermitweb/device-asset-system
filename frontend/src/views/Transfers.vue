<template>
  <div>
    <div class="page-header">
      <span class="page-title">调拨管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增调拨申请</el-button>
    </div>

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
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" title="新增调拨申请" width="600px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="选择资产">
          <el-select v-model="form.asset_id" filterable placeholder="搜索资产" style="width: 100%">
            <el-option v-for="a in assets" :key="a.id" :label="`${a.asset_code} - ${a.name}`" :value="a.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="原部门">
          <el-select v-model="form.from_department_id" placeholder="请选择" style="width: 100%">
            <el-option v-for="d in departments" :key="d.id" :label="d.name" :value="d.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="目标部门">
          <el-select v-model="form.to_department_id" placeholder="请选择" style="width: 100%">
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

<script setup lang="ts"
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const list = ref([]);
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
    await ElMessageBox.confirm('确定审批通过？', '提示');
    await api.put(`/business/transfers/${row.id}/approve`);
    ElMessage.success('审批成功');
    loadData();
  } catch {}
};

const handleComplete = async (row) => {
  try {
    await ElMessageBox.confirm('确认完成调拨？系统将自动更新资产归属', '提示');
    await api.put(`/business/transfers/${row.id}/complete`);
    ElMessage.success('调拨完成');
    loadData();
  } catch {}
};

const transferStatusText = (s) => ({ pending: '待审批', approved: '已审批', completed: '已完成' }[s] || s);
const transferStatusTag = (s) => ({ pending: 'warning', approved: 'primary', completed: 'success' }[s] || '');

onMounted(() => { loadData(); loadDict(); });
</script>
