<template>
  <div>
    <div class="page-header">
      <span class="page-title">角色权限管理</span>
      <el-button type="primary" @click="openCreateRoleDialog"><el-icon><Plus /></el-icon> 新建角色</el-button>
    </div>

    <div class="card">
      <el-row :gutter="20">
        <el-col :span="8">
          <div class="role-list">
            <div class="section-title">角色列表</div>
            <div
              v-for="(role, key) in roleList"
              :key="key"
              class="role-item"
              :class="{ active: currentRoleKey === key }"
              @click="selectRole(key)"
            >
              <div class="role-name">
                <el-icon><User /></el-icon>
                <span>{{ role.name }}</span>
              </div>
              <div class="role-meta">
                <el-tag size="small" type="info">{{ key }}</el-tag>
                <span class="perm-count">{{ (role.permissions || []).includes('*') ? '全部权限' : (role.permissions || []).length + ' 项权限' }}</span>
              </div>
            </div>
          </div>
        </el-col>
        <el-col :span="16">
          <div v-if="currentRoleKey" class="permission-panel">
            <div class="section-title">
              权限配置：{{ currentRole.name }}
              <el-tag style="margin-left: 8px" type="info" v-if="isSystemRole">系统内置</el-tag>
            </div>
            <div class="role-desc" v-if="currentRole.description">{{ currentRole.description }}</div>

            <el-form label-position="top" style="margin-top: 10px">
              <el-form-item label="角色名称">
                <el-input v-model="currentRole.name" />
              </el-form-item>
              <el-form-item label="角色描述">
                <el-input v-model="currentRole.description" type="textarea" :rows="2" />
              </el-form-item>
            </el-form>

            <el-divider content-position="left">权限配置</el-divider>
            <el-row :gutter="12" class="perm-group-row">
              <el-col :xs="24" :sm="12" :lg="8" :xl="6" v-for="group in permissionGroups" :key="group.group">
                <el-card shadow="never" class="perm-group" style="margin-bottom: 12px">
                  <template #header>
                    <div class="perm-group-header">
                      <strong>{{ group.group }}</strong>
                      <el-checkbox
                        :model-value="isGroupAllSelected(group)"
                        :indeterminate="isGroupPartiallySelected(group)"
                        @change="toggleGroup(group, $event)"
                      >全选</el-checkbox>
                    </div>
                  </template>
                  <el-checkbox-group v-model="currentRole.permissions">
                    <el-checkbox v-for="item in group.items" :key="item.key" :value="item.key" :label="item.key">
                      {{ item.label }}
                    </el-checkbox>
                  </el-checkbox-group>
                </el-card>
              </el-col>
            </el-row>

            <div style="margin-top: 20px; text-align: right">
              <el-button @click="loadData">重置/取消</el-button>
              <el-button type="danger" @click="deleteRole">删除角色</el-button>
              <el-button type="primary" @click="saveRole">保存</el-button>
            </div>
          </div>
          <el-empty v-else description="请从左侧选择一个角色" />
        </el-col>
      </el-row>
    </div>

    <el-dialog v-model="createRoleDialog" title="新建角色" width="var(--dialog-w-sm)">
      <el-form :model="newRole" label-width="100px">
        <el-form-item label="角色标识">
          <el-input v-model="newRole.key" placeholder="英文标识，如 auditor" />
        </el-form-item>
        <el-form-item label="角色名称">
          <el-input v-model="newRole.name" placeholder="角色显示名称" />
        </el-form-item>
        <el-form-item label="角色描述">
          <el-input v-model="newRole.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createRoleDialog = false">取消</el-button>
        <el-button type="primary" @click="createRole">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';
import { useAuthStore } from '../stores/auth';

const authStore = useAuthStore();
const roleList = ref({});
const permissionGroups = ref([]);
const currentRoleKey = ref('');
const createRoleDialog = ref(false);
const newRole = reactive({ key: '', name: '', description: '' });

const currentRole = computed(() => roleList.value[currentRoleKey.value] || { name: '', description: '', permissions: [] });

const loadData = async () => {
  try {
    const [rolesRes, defRes] = await Promise.all([
      api.get('/permissions/roles'),
      api.get('/permissions/definitions')
    ]);
    roleList.value = rolesRes;
    permissionGroups.value = defRes.permissions;
    if (!currentRoleKey.value && Object.keys(rolesRes).length) {
      currentRoleKey.value = Object.keys(rolesRes)[0];
    }
  } catch (e) {
    console.error(e);
  }
};

const selectRole = (key) => {
  currentRoleKey.value = key;
};

const openCreateRoleDialog = () => {
  Object.assign(newRole, { key: '', name: '', description: '' });
  createRoleDialog.value = true;
};

const createRole = async () => {
  if (!newRole.key || !newRole.name) {
    ElMessage.warning('请填写角色标识和名称');
    return;
  }
  if (roleList.value[newRole.key]) {
    ElMessage.warning('该角色标识已存在');
    return;
  }
  roleList.value[newRole.key] = { name: newRole.name, description: newRole.description, permissions: [] };
  try {
    await api.put(`/permissions/roles/${newRole.key}`, roleList.value[newRole.key]);
    ElMessage.success('创建成功');
    createRoleDialog.value = false;
    currentRoleKey.value = newRole.key;
  } catch {}
};

const saveRole = async () => {
  try {
    await api.put(`/permissions/roles/${currentRoleKey.value}`, currentRole.value);
    ElMessage.success('保存成功');
    syncUserPermissions();
  } catch {}
};

const deleteRole = async () => {
  try {
    await ElMessageBox.confirm(`确定删除角色「${currentRole.value.name}」？该角色下的用户将失去对应权限，且操作不可恢复。`, '删除角色', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/permissions/roles/${currentRoleKey.value}`);
    ElMessage.success('删除成功');
    delete roleList.value[currentRoleKey.value];
    const keys = Object.keys(roleList.value);
    currentRoleKey.value = keys[0] || '';
  } catch {}
};

const syncUserPermissions = async () => {
  try {
    const res = await api.get('/permissions/user-permissions');
    // 同步更新会话内权限（以 /auth/me 为准，这里用于即时刷新前端显示）
    authStore.permissions = Array.isArray(res.permissions) ? res.permissions : authStore.permissions;
    if (authStore.user) authStore.user.permissions = authStore.permissions;
  } catch {}
};

const isGroupAllSelected = (group) => {
  const perms = currentRole.value.permissions || [];
  return group.items.every(i => perms.includes(i.key));
};

const isGroupPartiallySelected = (group) => {
  const perms = currentRole.value.permissions || [];
  const selected = group.items.filter(i => perms.includes(i.key)).length;
  return selected > 0 && selected < group.items.length;
};

const toggleGroup = (group, checked) => {
  const perms = [...(currentRole.value.permissions || [])];
  if (checked) {
    group.items.forEach(i => { if (!perms.includes(i.key)) perms.push(i.key); });
  } else {
    group.items.forEach(i => { const idx = perms.indexOf(i.key); if (idx > -1) perms.splice(idx, 1); });
  }
  currentRole.value.permissions = perms;
};

onMounted(loadData);
</script>

<style scoped>
.role-list { max-height: 560px; overflow-y: auto; }
.section-title { font-weight: bold; font-size: var(--font-size-md); margin-bottom:var(--spacing-1_5); padding-bottom:var(--spacing-sm); border-bottom: 1px solid var(--border-color-lighter); }
.role-item { padding:var(--spacing-1_5); border: 1px solid var(--border-color-lighter); border-radius: 6px; margin-bottom:var(--spacing-1_5); cursor: pointer; transition: all .2s; }
.role-item:hover { border-color: var(--primary-color); background: var(--primary-color-light); }
.role-item.active { border-color: var(--primary-color); background: var(--primary-color-light); box-shadow: 0 2px 6px rgba(64,158,255,.2); }
.role-name { display: flex; align-items: center; gap:var(--spacing-sm); font-weight: 500; }
.role-meta { display: flex; justify-content: space-between; align-items: center; margin-top:var(--spacing-0_75); font-size: var(--font-size-xs); color: var(--text-secondary); }
.perm-count { color: var(--primary-color); }
.perm-group-header { display: flex; justify-content: space-between; align-items: center; }
.role-desc { color: var(--text-regular); font-size: var(--font-size-sm); }
</style>































