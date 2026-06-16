import { createRouter, createWebHistory } from 'vue-router';

const routes = [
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
      { path: 'assets', name: 'Assets', component: () => import('../views/Assets.vue'), meta: { title: '资产管理', permission: 'assets:view' } },
      { path: 'assets/new', name: 'AssetNew', component: () => import('../views/AssetForm.vue'), meta: { title: '新增资产', permission: 'assets:create' } },
      { path: 'assets/:id/edit', name: 'AssetEdit', component: () => import('../views/AssetForm.vue'), meta: { title: '编辑资产', permission: 'assets:update' } },
      { path: 'assets/:id', name: 'AssetDetail', component: () => import('../views/AssetDetail.vue'), meta: { title: '资产详情', permission: 'assets:view' } },
      { path: 'transfers', name: 'Transfers', component: () => import('../views/Transfers.vue'), meta: { title: '调拨管理', permission: 'transfers:view' } },
      { path: 'repairs', name: 'Repairs', component: () => import('../views/Repairs.vue'), meta: { title: '维修管理', permission: 'repairs:view' } },
      { path: 'scraps', name: 'Scraps', component: () => import('../views/Scraps.vue'), meta: { title: '报废管理', permission: 'scraps:view' } },
      { path: 'inventory', name: 'Inventory', component: () => import('../views/Inventory.vue'), meta: { title: '盘点管理', permission: 'inventory:create' } },
      { path: 'master/categories', name: 'Categories', component: () => import('../views/Categories.vue'), meta: { title: '资产类别', permission: 'categories:view' } },
      { path: 'master/departments', name: 'Departments', component: () => import('../views/Departments.vue'), meta: { title: '部门管理', permission: 'departments:view' } },
      { path: 'master/suppliers', name: 'Suppliers', component: () => import('../views/Suppliers.vue'), meta: { title: '供应商管理', permission: 'suppliers:view' } },
      { path: 'master/locations', name: 'Locations', component: () => import('../views/Locations.vue'), meta: { title: '存放地点', permission: 'locations:view' } },
      { path: 'users', name: 'Users', component: () => import('../views/Users.vue'), meta: { title: '用户管理', permission: 'users:view' } },
      { path: 'permissions', name: 'Permissions', component: () => import('../views/Permissions.vue'), meta: { title: '角色权限', requiresAdmin: true } },
      { path: 'reports', name: 'Reports', component: () => import('../views/Reports.vue'), meta: { title: '统计报表', permission: 'reports:view' } },
      { path: 'import', name: 'Import', component: () => import('../views/Import.vue'), meta: { title: '数据导入', permission: 'assets:import' } },
      { path: 'logs', name: 'Logs', component: () => import('../views/Logs.vue'), meta: { title: '操作日志', permission: 'logs:view' } },
      { path: 'settings', name: 'Settings', component: () => import('../views/SystemSettings.vue'), meta: { title: '系统设置', requiresAdmin: true } },
      { path: 'monitoring', name: 'Monitoring', component: () => import('../views/Monitoring.vue'), meta: { title: '系统监控', permission: 'monitoring:view' } },
      { path: 'api-docs', name: 'ApiDocs', component: () => import('../views/ApiDocs.vue'), meta: { title: 'API 文档', requiresAdmin: true } }
    ]
  }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

const getUserPermissions = () => {
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (!user) return [];
    if (user.role === 'admin') return ['*'];
    return user.permissions || [];
  } catch {
    return [];
  }
};

const hasPerm = (required, perms) => {
  if (perms.includes('*')) return true;
  if (!required) return true;
  return perms.includes(required);
};

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token');
  if (to.path !== '/login' && !token) {
    next('/login');
    return;
  }
  try {
    const user = JSON.parse(localStorage.getItem('user') || 'null');
    if (!user) {
      if (to.path !== '/login') next('/login');
      else next();
      return;
    }
    if (to.meta?.requiresAdmin && user.role !== 'admin') {
      next('/dashboard');
      return;
    }
    const perms = getUserPermissions();
    if (to.meta?.permission && !hasPerm(to.meta.permission, perms)) {
      next('/dashboard');
      return;
    }
    next();
  } catch {
    next('/login');
  }
});

export const checkPermission = (required) => {
  const perms = getUserPermissions();
  return hasPerm(required, perms);
};

export default router;
