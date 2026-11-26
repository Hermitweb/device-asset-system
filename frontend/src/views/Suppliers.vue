<template>
  <div>
    <div class="page-header">
      <span class="page-title">供应商管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增供应商</el-button>
    </div>
    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="name" label="供应商名称" />
        <el-table-column prop="contact" label="联系人" width="120" />
        <el-table-column prop="phone" label="电话" width="140" />
        <el-table-column prop="address" label="地址" show-overflow-tooltip />
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="dialogVisible" title="编辑供应商" width="var(--dialog-w-md)">
      <el-form :model="form" label-width="100px">
        <el-form-item label="供应商名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="联系人"><el-input v-model="form.contact" /></el-form-item>
        <el-form-item label="电话"><el-input v-model="form.phone" /></el-form-item>
        <el-form-item label="地址"><el-input v-model="form.address" type="textarea" :rows="2" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const list = ref([]);
const loading = ref(false);
const dialogVisible = ref(false);
const form = reactive({ id: null, name: '', contact: '', phone: '', address: '' });

const loadData = async () => { loading.value = true; try { list.value = await api.get('/master/suppliers'); } finally { loading.value = false; } };
const openDialog = (row) => { Object.assign(form, row || { id: null, name: '', contact: '', phone: '', address: '' }); dialogVisible.value = true; };
const handleSubmit = async () => {
  if (form.id) { await api.put(`/master/suppliers/${form.id}`, form); ElMessage.success('更新成功'); }
  else { await api.post('/master/suppliers', form); ElMessage.success('创建成功'); }
  dialogVisible.value = false; loadData();
};
const handleDelete = async (row) => {
  try { await ElMessageBox.confirm(`确定删除供应商「${row.name}」？此操作不可恢复。`, '删除供应商', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' }); await api.delete(`/master/suppliers/${row.id}`); ElMessage.success('删除成功'); loadData(); } catch {}
};
onMounted(loadData);
</script>
