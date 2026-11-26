<template>
  <el-container class="layout-container">
    <el-aside :width="isCollapse ? '64px' : '220px'" class="aside" :class="{ 'mobile-open': mobileMenuOpen }">
      <div class="logo">
        <img v-if="systemConfig.system_logo" :src="systemConfig.system_logo" class="logo-img" />
        <el-icon v-else :size="24" color="var(--sidebar-active-color)"><Monitor /></el-icon>
        <span v-if="!isCollapse || mobileMenuOpen" class="logo-text">{{ systemConfig.system_name }}</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        :collapse="isCollapse && !mobileMenuOpen"
        @select="handleMenuSelect"
      >
        <el-menu-item index="/dashboard">
          <el-icon><Odometer /></el-icon>
          <template #title>仪表盘</template>
        </el-menu-item>

        <el-menu-item-group title="资产业务">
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
        </el-menu-item-group>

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

        <el-menu-item-group title="系统管理">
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
          <el-menu-item v-if="isAdmin" index="/trash">
            <el-icon><Delete /></el-icon>
            <template #title>回收站</template>
          </el-menu-item>
        </el-menu-item-group>

        <el-menu-item-group title="其他">
          <el-menu-item index="/messages">
            <el-icon><Files /></el-icon>
            <template #title>消息中心</template>
          </el-menu-item>
          <el-menu-item v-if="isAdmin" index="/api-docs">
            <el-icon><Reading /></el-icon>
            <template #title>API 文档</template>
          </el-menu-item>
        </el-menu-item-group>
      </el-menu>
    </el-aside>
    <!-- 手机端抽屉遮罩：点击关闭菜单 -->
    <div v-if="isMobile && mobileMenuOpen" class="mobile-mask" @click="mobileMenuOpen = false"></div>
    <el-container>
      <el-header class="header">
        <el-icon class="collapse-btn" :size="20" @click="toggleSidebar">
          <Fold v-if="!isCollapse && !isMobile" />
          <Expand v-else-if="!isMobile" />
          <Menu v-else />
        </el-icon>
        <div class="header-right">
          <el-dropdown @command="handleCommand">
            <span class="user-info">
              <el-avatar :size="32" :icon="UserIcon" />
              <span class="username">{{ user?.real_name || user?.username }}</span>
              <el-icon><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu class="user-dropdown-menu">
                <el-dropdown-item command="profile">
                  <el-icon><User /></el-icon><span>个人资料</span>
                </el-dropdown-item>
                <el-dropdown-item command="password">
                  <el-icon><Lock /></el-icon><span>修改密码</span>
                </el-dropdown-item>
                <el-dropdown-item divided command="logout" class="danger-item">
                  <el-icon><SwitchButton /></el-icon><span>退出登录</span>
                </el-dropdown-item>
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

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessageBox, ElMessage } from 'element-plus';
import { User as UserIcon, Monitor, Odometer, Goods, Sort, Tools, Delete, Finished, Setting, DataAnalysis, Upload, Document, Fold, Expand, ArrowDown, View, Lock, Reading } from '@element-plus/icons-vue';
import api from '../api';
import { useAuthStore } from '../stores/auth';
import type { SystemConfig } from '../types';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
// 响应式侧栏：<992 折叠为图标栏；<768（手机）改为抽屉式，把 64px 宽度还给内容
const isCollapse = ref(typeof window !== 'undefined' && window.innerWidth < 992);
const isMobile = ref(typeof window !== 'undefined' && window.innerWidth < 768);
const mobileMenuOpen = ref(false);
if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    isCollapse.value = w < 992;
    const nowMobile = w < 768;
    if (nowMobile !== isMobile.value) {
      isMobile.value = nowMobile;
      mobileMenuOpen.value = false;
    }
  });
}
// 汉堡按钮：手机端打开抽屉，平板/桌面端切换折叠
const toggleSidebar = () => {
  if (isMobile.value) {
    mobileMenuOpen.value = !mobileMenuOpen.value;
  } else {
    isCollapse.value = !isCollapse.value;
  }
};
const activeMenu = computed(() => route.path);
const user = computed(() => authStore.user);
const isAdmin = computed(() => authStore.isAdmin);
const hasPerm = (required: string) => authStore.hasPermission(required);

const defaultConfig: SystemConfig = { system_name: '设备资产管理系统', system_logo: '' };
const systemConfig = ref<SystemConfig>({ ...defaultConfig });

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
      await ElMessageBox.confirm('确定要退出登录吗？', '退出登录', { type: 'info', confirmButtonText: '退出', cancelButtonText: '取消' });
      // 调用后端清除 HttpOnly Cookie，并清空前端会话
      await authStore.logout();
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
    if (isMobile.value) mobileMenuOpen.value = false;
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
  background-color: var(--sidebar-bg);
  transition: width var(--transition-base);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  /* Element Plus 菜单主题变量：统一为低饱和深蓝紫，消除与 Logo 区的撞色 */
  --el-menu-bg-color: var(--sidebar-bg);
  --el-menu-text-color: var(--sidebar-text);
  --el-menu-active-color: var(--sidebar-active-color);
  --el-menu-hover-bg-color: var(--sidebar-hover-bg);
}
/* 手机端抽屉式侧栏：默认滑出屏幕，打开时覆盖在内容之上 */
.mobile-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 1000;
}
@media (max-width: 767px) {
  .layout-container > .aside {
    position: fixed !important;
    left: 0;
    top: 0;
    z-index: 1001;
    width: 240px !important;
    transform: translateX(-100%);
    transition: transform var(--transition-base);
    box-shadow: var(--shadow-md);
  }
  .layout-container > .aside.mobile-open {
    transform: translateX(0);
  }
}
.aside :deep(.el-menu-item.is-active) {
  background-color: var(--sidebar-active-bg);
}
.logo {
  height: calc(var(--spacing-unit) * 7.5); /* 60px */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap:var(--spacing-xs);
  color: var(--color-white);
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
}
.logo-text {
  white-space: nowrap;
}
.logo-img {
  height: calc(var(--spacing-unit) * 4); /* 32px */
  max-width: calc(var(--spacing-unit) * 15); /* 120px */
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
  width: 3px; /* Half of spacing-unit */
}
.aside .el-menu::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: var(--radius-xs);
}
.aside .el-menu::-webkit-scrollbar-track {
  background: transparent;
}
/* 菜单分组标题：细体大写字距，折叠态由 Element Plus 自动隐藏 */
.aside .el-menu-item-group__title {
  padding: var(--spacing-md) var(--spacing-lg) var(--spacing-xs);
  font-size: 11px;
  color: var(--text-placeholder);
  letter-spacing: 1.2px;
  line-height: 1.4;
}
.aside .el-menu-item,
.aside .el-sub-menu-title {
  height: calc(var(--spacing-unit) * 6.25); /* 50px */
  line-height: calc(var(--spacing-unit) * 6.25);
}
.header {
  background: var(--color-white);
  border-bottom: 1px solid var(--border-color-light);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding:var(--spacing-sm) var(--spacing-md);
}
.collapse-btn {
  cursor: pointer;
  color: var(--text-regular);
}
.header-right {
  display: flex;
  align-items: center;
}
.user-info {
  display: flex;
  align-items: center;
  gap:var(--spacing-sm);
  cursor: pointer;
  color: var(--text-primary);
}
.username {
  font-size: var(--font-size-base);
}
.main-content {
  background: var(--bg-color-page);
  padding:var(--spacing-md);
  overflow-y: auto;
}
/* 超宽屏内容聚集：限制内容最大宽度并居中，避免卡片在 1920px+ 被过度拉伸 */
.main-content > * {
  max-width: 1600px;
  margin-left: auto;
  margin-right: auto;
  width: 100%;
}
.fade-enter-active,
.fade-leave-active {
  transition: var(--transition-fade);
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

