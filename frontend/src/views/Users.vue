<template>
  <div>
    <div class="page-header">
      <span class="page-title">用户管理</span>
      <el-button type="primary" @click="openDialog()"><el-icon><Plus /></el-icon> 新增用户</el-button>
    </div>

    <div class="search-bar">
      <el-input v-model="keyword" placeholder="搜索用户名 / 姓名 / 电话" clearable style="width: 240px" />
      <span class="search-hint">共 {{ list.length }} 个用户</span>
    </div>

    <div class="card">
      <el-table :data="filteredList" v-loading="loading" stripe border class="users-table">
        <el-table-column prop="id" label="ID" width="70" align="center" />
        <el-table-column prop="username" label="用户名" min-width="120" />
        <el-table-column prop="real_name" label="姓名" min-width="120" />
        <el-table-column prop="role" label="角色" min-width="140">
          <template #default="{ row }">
            <el-tag :type="row.role === 'admin' ? 'danger' : 'info'">
              {{ getRoleLabel(row.role) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="phone" label="电话" min-width="140" />
        <el-table-column prop="created_at" label="创建时间" width="160" />
        <el-table-column label="操作" width="190" fixed="right" class-name="row-actions">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="warning" link @click="resetPassword(row)">重置密码</el-button>
            <el-button size="small" type="danger" link class="danger-action" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="resetDialogVisible" title="重置用户密码" width="var(--dialog-w-sm)">
      <el-alert type="info" :closable="false" show-icon style="margin-bottom:var(--spacing-sm)">
        为「{{ resetTarget?.real_name || resetTarget?.username }}」设置新密码。密码至少 8 位且须同时包含字母和数字。
      </el-alert>
      <el-form :model="resetForm" label-width="90px">
        <el-form-item label="新密码">
          <el-input v-model="resetForm.password" type="password" show-password placeholder="请输入新密码" />
        </el-form-item>
        <el-form-item label="确认密码">
          <el-input v-model="resetForm.confirm" type="password" show-password placeholder="再次输入新密码" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resetDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="resetting" @click="confirmResetPassword">确认重置</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="dialogVisible" title="编辑用户" width="var(--dialog-w-md)">
      <el-form :model="form" label-width="100px">
        <el-form-item label="用户名">
          <el-input v-model="form.username" placeholder="3-30 位字母/数字/点/下划线/连字符" />
        </el-form-item>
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

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const list = ref([]);
const keyword = ref('');
const roleList = ref({});
const loading = ref(false);
const filteredList = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return list.value;
  return list.value.filter(u =>
    [u.username, u.real_name, u.phone].some(v => String(v || '').toLowerCase().includes(kw))
  );
});
const dialogVisible = ref(false);
const form = reactive({ id: null, username: '', password: '', real_name: '', role: 'user', phone: '' });

const resetDialogVisible = ref(false);
const resetting = ref(false);
const resetTarget = ref(null);
const resetForm = reactive({ password: '', confirm: '' });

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
  if (!/^[A-Za-z0-9_.-]{3,30}$/.test(form.username || '')) {
    ElMessage.warning('用户名须为 3-30 位字母、数字、点、下划线或连字符');
    return;
  }
  try {
    if (form.id) {
      await api.put(`/master/users/${form.id}`, form);
      ElMessage.success('更新成功');
    } else {
      if (!form.password) {
        ElMessage.warning('请填写初始密码');
        return;
      }
      await api.post('/master/users', form);
      ElMessage.success('创建成功');
    }
    dialogVisible.value = false;
    loadData();
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '保存失败');
  }
};

const handleDelete = async (row) => {
  if (row.username === 'admin') { ElMessage.warning('不能删除管理员'); return; }
  try {
    await ElMessageBox.confirm(`确定删除用户「${row.username}」？此操作不可恢复。`, '删除用户', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/master/users/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};

const resetPassword = (row) => {
  resetTarget.value = row;
  Object.assign(resetForm, { password: '', confirm: '' });
  resetDialogVisible.value = true;
};

const confirmResetPassword = async () => {
  if (!resetForm.password) {
    ElMessage.warning('请输入新密码');
    return;
  }
  if (resetForm.password !== resetForm.confirm) {
    ElMessage.warning('两次输入的密码不一致');
    return;
  }
  if (resetForm.password.length < 8 || !/[A-Za-z]/.test(resetForm.password) || !/[0-9]/.test(resetForm.password)) {
    ElMessage.warning('密码至少 8 位且须同时包含字母和数字');
    return;
  }
  resetting.value = true;
  try {
    await api.put(`/master/users/${resetTarget.value.id}`, { password: resetForm.password });
    ElMessage.success('密码已重置');
    resetDialogVisible.value = false;
    loadData();
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '重置失败');
  } finally {
    resetting.value = false;
  }
};

onMounted(loadData);
</script>

<style scoped>
.search-hint {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}
.row-actions .el-button {
  margin-right: var(--spacing-sm);
}
.row-actions .danger-action {
  margin-left: var(--spacing-xs);
}
</style>
