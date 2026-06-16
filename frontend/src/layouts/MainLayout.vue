<template>
  <el-container class="layout-container">
    <el-aside :width="isCollapse ? '64px' : '220px'" class="aside">
      <div class="logo">
        <img v-if="systemConfig.system_logo" :src="systemConfig.system_logo" class="logo-img" />
        <el-icon v-else :size="24" color="#fff"><Monitor /></el-icon>
        <span v-if="!isCollapse" class="logo-text">{{ systemConfig.system_name }}</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        :collapse="isCollapse"
        background-color="#001529"
        text-color="#fff"
        active-text-color="#409EFF"
        @select="handleMenuSelect"
      >
        <el-menu-item index="/dashboard">
          <el-icon><Odometer /></el-icon>
          <template #title>仪表盘</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('assets:view')" index="/assets">
          <el-icon><Goods /></el-icon>
          <template #title>资产管理</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('transfers:view')" index="/transfers">
          <el-icon><Sort /></el-icon>
          <template #title>调拨管理</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('repairs:view')" index="/repairs">
          <el-icon><Tools /></el-icon>
          <template #title>维修管理</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('scraps:view')" index="/scraps">
          <el-icon><Delete /></el-icon>
          <template #title>报废管理</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('inventory:create')" index="/inventory">
          <el-icon><Finished /></el-icon>
          <template #title>盘点管理</template>
        </el-menu-item>
        <el-sub-menu v-if="hasPerm('categories:view') || hasPerm('departments:view') || hasPerm('suppliers:view') || hasPerm('locations:view')" index="master">
          <template #title>
            <el-icon><Setting /></el-icon>
            <span>基础数据</span>
          </template>
          <el-menu-item v-if="hasPerm('categories:view')" index="/master/categories">资产类别</el-menu-item>
          <el-menu-item v-if="hasPerm('departments:view')" index="/master/departments">部门管理</el-menu-item>
          <el-menu-item v-if="hasPerm('suppliers:view')" index="/master/suppliers">供应商</el-menu-item>
          <el-menu-item v-if="hasPerm('locations:view')" index="/master/locations">存放地点</el-menu-item>
        </el-sub-menu>
        <el-menu-item v-if="hasPerm('users:view')" index="/users">
          <el-icon><User /></el-icon>
          <template #title>用户管理</template>
        </el-menu-item>
        <el-menu-item v-if="isAdmin" index="/permissions">
          <el-icon><Lock /></el-icon>
          <template #title>角色权限</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('reports:view')" index="/reports">
          <el-icon><DataAnalysis /></el-icon>
          <template #title>统计报表</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('assets:import')" index="/import">
          <el-icon><Upload /></el-icon>
          <template #title>数据导入</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('logs:view')" index="/logs">
          <el-icon><Document /></el-icon>
          <template #title>操作日志</template>
        </el-menu-item>
        <el-menu-item v-if="hasPerm('monitoring:view')" index="/monitoring">
          <el-icon><View /></el-icon>
          <template #title>系统监控</template>
        </el-menu-item>
        <el-menu-item v-if="isAdmin" index="/settings">
          <el-icon><Tools /></el-icon>
          <template #title>系统设置</template>
        </el-menu-item>
        <el-menu-item v-if="isAdmin" index="/api-docs">
          <el-icon><Reading /></el-icon>
          <template #title>API 文档</template>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header class="header">
        <el-icon class="collapse-btn" :size="20" @click="isCollapse = !isCollapse">
          <Fold v-if="!isCollapse" />
          <Expand v-else />
        </el-icon>
        <div class="header-right">
          <el-dropdown @command="handleCommand">
            <span class="user-info">
              <el-avatar :size="32" :icon="UserIcon" />
              <span class="username">{{ user?.real_name || user?.username }}</span>
              <el-icon><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="profile">个人资料</el-dropdown-item>
                <el-dropdown-item command="password">修改密码</el-dropdown-item>
                <el-dropdown-item divided command="logout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>
      <el-main class="main-content">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox, ElMessage } from 'element-plus';
import { User as UserIcon, Monitor, Odometer, Goods, Sort, Tools, Delete, Finished, Setting, DataAnalysis, Upload, Document, Fold, Expand, ArrowDown, View, Lock, Reading } from '@element-plus/icons-vue';
import api from '../api';

const route = useRoute();
const router = useRouter();
const isCollapse = ref(false);
const activeMenu = computed(() => route.path);
const user = computed(() => {
  try { return JSON.parse(localStorage.getItem('user') || 'null'); }
  catch { return null; }
});
const isAdmin = computed(() => user.value?.role === 'admin');

const hasPerm = (required) => {
  const u = user.value;
  if (!u) return false;
  if (u.role === 'admin') return true;
  const perms = u.permissions || [];
  return perms.includes('*') || perms.includes(required);
};

const defaultConfig = { system_name: '设备资产管理系统', system_logo: '' };
const systemConfig = ref({ ...defaultConfig });

const loadSystemConfig = async () => {
  try {
    const stored = localStorage.getItem('system_config');
    if (stored) {
      systemConfig.value = { ...defaultConfig, ...JSON.parse(stored) };
    }
    const cfg = await api.get('/settings/config');
    systemConfig.value = { ...defaultConfig, ...cfg };
    localStorage.setItem('system_config', JSON.stringify(systemConfig.value));
    document.title = systemConfig.value.system_name || '设备资产管理系统';
  } catch (e) {
    console.error('Failed to load system config', e);
  }
};

onMounted(() => {
  loadSystemConfig();
});

const handleCommand = async (cmd) => {
  if (cmd === 'logout') {
    try {
      await ElMessageBox.confirm('确定要退出登录吗？', '提示');
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      ElMessage.success('已退出');
      router.push('/login');
    } catch {}
  } else if (cmd === 'profile') {
    router.push('/settings');
  } else if (cmd === 'password') {
    router.push('/settings');
  }
};

const handleMenuSelect = (index) => {
  if (index && typeof index === 'string' && index.startsWith('/')) {
    if (route.path !== index) {
      router.push(index);
    }
  }
};
</script>

<style scoped>
.layout-container {
  height: 100vh;
}
.layout-container > .aside {
  height: 100vh;
}
.aside {
  background-color: #001529;
  transition: width 0.3s;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.logo {
  height: 60px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
}
.logo-text {
  white-space: nowrap;
}
.logo-img {
  height: 32px;
  max-width: 120px;
  object-fit: contain;
}
.aside .el-menu {
  border-right: none;
  flex: 1;
  height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}
.aside .el-menu::-webkit-scrollbar {
  width: 6px;
}
.aside .el-menu::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 3px;
}
.aside .el-menu::-webkit-scrollbar-track {
  background: transparent;
}
.aside .el-menu-item,
.aside .el-sub-menu-title {
  height: 50px;
  line-height: 50px;
}
.header {
  background: #fff;
  border-bottom: 1px solid #e6e6e6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
}
.collapse-btn {
  cursor: pointer;
  color: #606266;
}
.header-right {
  display: flex;
  align-items: center;
}
.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: #303133;
}
.username {
  font-size: 14px;
}
.main-content {
  background: #f5f7fa;
  padding: 20px;
  overflow-y: auto;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
