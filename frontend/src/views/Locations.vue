<template>
  <div>
    <div class="page-header">
      <span class="page-title">存放地点管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增地点</el-button>
    </div>
    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="name" label="地点名称" />
        <el-table-column prop="description" label="描述" />
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="dialogVisible" title="编辑地点" width="var(--dialog-w-md)">
      <el-form :model="form" label-width="100px">
        <el-form-item label="地点名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="form.description" type="textarea" :rows="3" /></el-form-item>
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
const form = reactive({ id: null, name: '', description: '' });

const loadData = async () => { loading.value = true; try { list.value = await api.get('/master/locations'); } finally { loading.value = false; } };
const openDialog = (row) => { Object.assign(form, row || { id: null, name: '', description: '' }); dialogVisible.value = true; };
const handleSubmit = async () => {
  if (form.id) { await api.put(`/master/locations/${form.id}`, form); ElMessage.success('更新成功'); }
  else { await api.post('/master/locations', form); ElMessage.success('创建成功'); }
  dialogVisible.value = false; loadData();
};
const handleDelete = async (row) => {
  try { await ElMessageBox.confirm(`确定删除地点「${row.name}」？此操作不可恢复。`, '删除地点', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' }); await api.delete(`/master/locations/${row.id}`); ElMessage.success('删除成功'); loadData(); } catch {}
};
onMounted(loadData);
</script>
