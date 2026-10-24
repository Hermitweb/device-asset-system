<template>
  <div>
    <div class="page-header">
      <span class="page-title">资产类别管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增类别</el-button>
    </div>
    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="name" label="类别名称" />
        <el-table-column prop="code" label="编码" width="120" />
        <el-table-column prop="depreciation_rate" label="折旧率(%)" width="120" />
        <el-table-column prop="useful_life" label="使用年限" width="100" />
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
    <el-dialog v-model="dialogVisible" title="编辑类别" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="类别名称"><el-input v-model="form.name" /></el-form-item>
        <el-form-item label="编码"><el-input v-model="form.code" /></el-form-item>
        <el-form-item label="折旧率(%)"><el-input-number v-model="form.depreciation_rate" :min="0" :max="100" /></el-form-item>
        <el-form-item label="使用年限"><el-input-number v-model="form.useful_life" :min="0" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">保存</el-button>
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
const form = reactive({ id: null, name: '', code: '', depreciation_rate: 0, useful_life: 0 });

const loadData = async () => { loading.value = true; try { list.value = await api.get('/master/categories'); } finally { loading.value = false; } };

const openDialog = (row) => {
  Object.assign(form, row || { id: null, name: '', code: '', depreciation_rate: 0, useful_life: 0 });
  dialogVisible.value = true;
};

const handleSubmit = async () => {
  if (form.id) {
    await api.put(`/master/categories/${form.id}`, form);
    ElMessage.success('更新成功');
  } else {
    await api.post('/master/categories', form);
    ElMessage.success('创建成功');
  }
  dialogVisible.value = false;
  loadData();
};

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除「${row.name}」？`, '提示', { type: 'warning' });
    await api.delete(`/master/categories/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};

onMounted(loadData);
</script>
