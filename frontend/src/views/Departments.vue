<template>
  <div>
    <div class="page-header">
      <span class="page-title">部门管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增部门</el-button>
    </div>
    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="name" label="部门名称" />
        <el-table-column prop="manager" label="负责人" width="150" />
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="dialogVisible" title="编辑部门" width="var(--dialog-w-md)">
      <el-form :model="form" label-width="100px">
        <el-form-item label="部门名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="负责人"><el-input v-model="form.manager" /></el-form-item>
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
const form = reactive({ id: null, name: '', manager: '' });

const loadData = async () => { loading.value = true; try { list.value = await api.get('/departments'); } finally { loading.value = false; } };
const openDialog = (row) => { Object.assign(form, row || { id: null, name: '', manager: '' }); dialogVisible.value = true; };
const handleSubmit = async () => {
  if (form.id) { await api.put(`/departments/${form.id}`, form); ElMessage.success('更新成功'); }
  else { await api.post('/departments', form); ElMessage.success('创建成功'); }
  dialogVisible.value = false; loadData();
};
const handleDelete = async (row) => {
  try { await ElMessageBox.confirm(`确定删除部门「${row.name}」？此操作不可恢复。`, '删除部门', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' }); await api.delete(`/departments/${row.id}`); ElMessage.success('删除成功'); loadData(); } catch {}
};
onMounted(loadData);
</script>
