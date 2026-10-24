<template>
  <div>
    <div class="page-header">
      <span class="page-title">报废管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增报废申请</el-button>
    </div>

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
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" title="新增报废申请" width="600px">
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

<script setup lang="ts"
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const list = ref([]);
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
    await ElMessageBox.confirm(`确定审批报废资产「${row.asset_name}」？`, '警告', { type: 'warning' });
    await api.put(`/business/scraps/${row.id}/approve`);
    ElMessage.success('审批成功，资产已标记为报废');
    loadData();
  } catch {}
};

const scrapStatusText = (s) => ({ pending: '待审批', approved: '已审批', completed: '已完成' }[s] || s);
const scrapStatusTag = (s) => ({ pending: 'warning', approved: 'danger', completed: 'info' }[s] || '');

onMounted(() => { loadData(); loadAssets(); });
</script>
