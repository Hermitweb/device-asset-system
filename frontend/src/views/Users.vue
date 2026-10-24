<template>
  <div>
    <div class="page-header">
      <span class="page-title">用户管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增用户</el-button>
    </div>

    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="70" />
        <el-table-column prop="username" label="用户名" width="120" />
        <el-table-column prop="real_name" label="姓名" width="120" />
        <el-table-column prop="role" label="角色" width="140">
          <template #default="{ row }">
            <el-tag :type="row.role === 'admin' ? 'danger' : 'info'">
              {{ getRoleLabel(row.role) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="phone" label="电话" width="140" />
        <el-table-column prop="created_at" label="创建时间" width="160" />
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="warning" link @click="resetPassword(row)">重置密码</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" title="编辑用户" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="用户名" v-if="!form.id"><el-input v-model="form.username" /></el-form-item>
        <el-form-item label="姓名"><el-input v-model="form.real_name" /></el-form-item>
        <el-form-item label="角色">
          <el-select v-model="form.role" style="width: 100%">
            <el-option
              v-for="(role, key) in roleList"
              :key="key"
              :label="role.name"
              :value="key"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="电话"><el-input v-model="form.phone" /></el-form-item>
        <el-form-item label="初始密码" v-if="!form.id"><el-input v-model="form.password" type="password" show-password /></el-form-item>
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
const roleList = ref({});
const loading = ref(false);
const dialogVisible = ref(false);
const form = reactive({ id: null, username: '', password: '', real_name: '', role: 'user', phone: '' });

const loadData = async () => {
  loading.value = true;
  try {
    const [users, roles] = await Promise.all([
      api.get('/master/users'),
      api.get('/permissions/roles').catch(() => ({}))
    ]);
    list.value = users;
    roleList.value = roles;
  } finally {
    loading.value = false;
  }
};

const getRoleLabel = (key) => {
  const role = roleList.value[key];
  return role ? role.name : key;
};

const openDialog = (row) => {
  Object.assign(form, row ? { ...row, password: '' } : { id: null, username: '', password: '', real_name: '', role: 'user', phone: '' });
  dialogVisible.value = true;
};

const handleSubmit = async () => {
  if (form.id) {
    await api.put(`/master/users/${form.id}`, form);
    ElMessage.success('更新成功');
  } else {
    await api.post('/master/users', form);
    ElMessage.success('创建成功');
  }
  dialogVisible.value = false;
  loadData();
};

const handleDelete = async (row) => {
  if (row.username === 'admin') { ElMessage.warning('不能删除管理员'); return; }
  try {
    await ElMessageBox.confirm(`确定删除用户「${row.username}」？`, '提示', { type: 'warning' });
    await api.delete(`/master/users/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};

const resetPassword = async (row) => {
  try {
    await ElMessageBox.confirm(`确定重置用户「${row.username}」的密码为 123456？`, '提示', { type: 'warning' });
    await api.put(`/master/users/${row.id}`, { password: '123456' });
    ElMessage.success('密码已重置');
  } catch {}
};

onMounted(loadData);
</script>
