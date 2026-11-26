import { type RouteRecordRaw } from 'vue-router';
import { createRouter, createWebHistory } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '../stores/auth';
import type { PermissionCode } from '../types';

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/Login.vue')
  },
  {
    path: '/',
    component: () => import('../layouts/MainLayout.vue'),
    redirect: '/dashboard',
    children: [
      { path: 'dashboard', name: 'Dashboard', component: () => import('../views/Dashboard.vue'), meta: { title: '仪表盘' } },
      { path: 'assets', name: 'Assets', component: () => import('../views/Assets.vue'), meta: { title: '资产管理', permission: 'assets:view' as PermissionCode } },
      { path: 'assets/new', name: 'AssetNew', component: () => import('../views/AssetForm.vue'), meta: { title: '新增资产', permission: 'assets:create' as PermissionCode } },
      { path: 'assets/:id/edit', name: 'AssetEdit', component: () => import('../views/AssetForm.vue'), meta: { title: '编辑资产', permission: 'assets:update' as PermissionCode } },
      { path: 'assets/:id', name: 'AssetDetail', component: () => import('../views/AssetDetail.vue'), meta: { title: '资产详情', permission: 'assets:view' as PermissionCode } },
      { path: 'transfers', name: 'Transfers', component: () => import('../views/Transfers.vue'), meta: { title: '调拨管理', permission: 'transfers:view' as PermissionCode } },
      { path: 'repairs', name: 'Repairs', component: () => import('../views/Repairs.vue'), meta: { title: '维修管理', permission: 'repairs:view' as PermissionCode } },
      { path: 'scraps', name: 'Scraps', component: () => import('../views/Scraps.vue'), meta: { title: '报废管理', permission: 'scraps:view' as PermissionCode } },
      { path: 'inventory', name: 'Inventory', component: () => import('../views/Inventory.vue'), meta: { title: '盘点管理', permission: 'inventory:create' as PermissionCode } },
      { path: 'master/categories', name: 'Categories', component: () => import('../views/Categories.vue'), meta: { title: '资产类别', permission: 'categories:view' as PermissionCode } },
      { path: 'master/departments', name: 'Departments', component: () => import('../views/Departments.vue'), meta: { title: '部门管理', permission: 'departments:view' as PermissionCode } },
      { path: 'master/suppliers', name: 'Suppliers', component: () => import('../views/Suppliers.vue'), meta: { title: '供应商管理', permission: 'suppliers:view' as PermissionCode } },
      { path: 'master/locations', name: 'Locations', component: () => import('../views/Locations.vue'), meta: { title: '存放地点', permission: 'locations:view' as PermissionCode } },
      { path: 'users', name: 'Users', component: () => import('../views/Users.vue'), meta: { title: '用户管理', permission: 'users:view' as PermissionCode } },
      { path: 'permissions', name: 'Permissions', component: () => import('../views/Permissions.vue'), meta: { title: '角色权限', requiresAdmin: true } },
      { path: 'reports', name: 'Reports', component: () => import('../views/Reports.vue'), meta: { title: '统计报表', permission: 'reports:view' as PermissionCode } },
      { path: 'import', name: 'Import', component: () => import('../views/Import.vue'), meta: { title: '数据导入', permission: 'assets:import' as PermissionCode } },
      { path: 'logs', name: 'Logs', component: () => import('../views/Logs.vue'), meta: { title: '操作日志', permission: 'logs:view' as PermissionCode } },
      { path: 'settings', name: 'Settings', component: () => import('../views/SystemSettings.vue'), meta: { title: '系统设置', requiresAdmin: true } },
      { path: 'monitoring', name: 'Monitoring', component: () => import('../views/Monitoring.vue'), meta: { title: '系统监控', permission: 'monitoring:view' as PermissionCode } },
      { path: 'api-docs', name: 'ApiDocs', component: () => import('../views/ApiDocs.vue'), meta: { title: 'API 文档', requiresAdmin: true } },
      { path: 'trash', name: 'Trash', component: () => import('../views/Trash.vue'), meta: { title: '回收站', requiresAdmin: true } },
      { path: 'messages', name: 'Messages', component: () => import('../views/Messages.vue'), meta: { title: '消息中心' } }
    ]
  },
  // 扫码入口：二维码内容为 /asset/<资产编码>，未登录时由下方 guard 跳转登录并带 redirect
  {
    path: '/asset/:code',
    name: 'AssetByCode',
    component: () => import('../views/AssetDetail.vue'),
    meta: { title: '资产详情', permission: 'assets:view' as PermissionCode }
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

/**
 * 全局前置守卫：完全基于 authStore 内存态判断登录与权限，
 * 不再读取 localStorage 中的 token / user。
 */
router.beforeEach(async (to, from, next) => {
  const authStore = useAuthStore();

  // 登录页：已登录用户无需重复访问
  if (to.path === '/login') {
    if (authStore.isAuthenticated) {
      return next({ path: '/' });
    }
    return next(true);
  }

  // 受保护路由：若尚未建立会话，则尝试从后端拉取当前用户
  if (!authStore.isAuthenticated) {
    try {
      await authStore.fetchUser();
      return next();
    } catch (e) {
      return next({ path: '/login', query: { redirect: to.fullPath } });
    }
  }

  // 管理员专用页面
  if (to.meta?.requiresAdmin && !authStore.isAdmin) {
    ElMessage.warning('无权限访问该页面');
    return next({ path: '/dashboard' });
  }

  // 细粒度权限校验
  if (to.meta?.permission && !authStore.hasPermission(to.meta.permission as PermissionCode)) {
    ElMessage.warning('无权限访问该页面');
    return next({ path: '/dashboard' });
  }

  return next(true);
});

export default router;
