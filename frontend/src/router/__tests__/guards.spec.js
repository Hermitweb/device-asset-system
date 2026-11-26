import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';

// ---------------------------------------------------------------------------
// 依赖模拟（vi.mock 会被提升到模块顶部，因此被工厂函数引用的对象必须定义在
// vi.hoisted 内，否则会出现 TDZ 引用错误）
// ---------------------------------------------------------------------------
const hoisted = vi.hoisted(() => ({
  /** 被 router 读取的 authStore 假实现 */
  store: {
    token: '',
    user: null,
    permissions: [],
    forcePwdChange: false,
    isAuthenticated: false,
    isAdmin: false,
    fetchUser: vi.fn(),
    hasPermission: vi.fn(),
    clearSession: vi.fn()
  },
  api: {
    get: vi.fn(),
    post: vi.fn()
  },
  message: {
    warning: vi.fn(),
    error: vi.fn(),
    success: vi.fn()
  },
  /** 路由组件的轻量占位实现 */
  stub: { template: '<div class="stub" />' }
}));

// 用假 store 顶替真实 authStore，避免守卫间接触发网络请求
vi.mock('../../stores/auth', () => ({
  useAuthStore: () => hoisted.store
}));

vi.mock('../../api', () => ({ default: hoisted.api }));

// ElMessage 会操作 DOM，这里仅记录调用
vi.mock('element-plus', () => ({
  ElMessage: hoisted.message
}));

// 路由懒加载组件：全部替换为轻量占位，测试只关注守卫逻辑
vi.mock('../../layouts/MainLayout.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Login.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Dashboard.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Assets.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/AssetForm.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/AssetDetail.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Transfers.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Repairs.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Scraps.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Inventory.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Categories.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Departments.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Suppliers.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Locations.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Users.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Permissions.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Reports.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Import.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Logs.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/SystemSettings.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/Monitoring.vue', () => ({ default: hoisted.stub }));
vi.mock('../../views/ApiDocs.vue', () => ({ default: hoisted.stub }));

import router from '../index';

/** 把假 store 重置为「已登录的普通用户」 */
function loginAs(user = { id: 1, username: 'bob', role: 'user' }, permissions = []) {
  hoisted.store.user = user;
  hoisted.store.permissions = permissions;
  hoisted.store.isAuthenticated = true;
  // 与真实 store 一致：isSuper 标志优先，role === 'admin' 为兼容回退
  hoisted.store.isAdmin = user?.isSuper === true || user?.role === 'admin';
}

/**
 * 先以普通用户身份导航到指定位置，避免下一条 push 因为「目标与当前路由相同」
 * 被 vue-router 判定为重复导航（NAVIGATION_DUPLICATED）而跳过守卫。
 */
async function parkAt(path, permissions = []) {
  loginAs({ id: 9, username: 'park', role: 'user' }, permissions);
  hoisted.store.hasPermission.mockImplementation((perm) => permissions.includes(perm));
  await router.push(path);
}

/** 把假 store 重置为「未登录」 */
function logout() {
  hoisted.store.user = null;
  hoisted.store.permissions = [];
  hoisted.store.isAuthenticated = false;
  hoisted.store.isAdmin = false;
}

describe('router 全局前置守卫', () => {
  beforeAll(async () => {
    // 让 history 处于已知状态
    await router.push('/login');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    logout();
    hoisted.store.fetchUser.mockResolvedValue(undefined);
    hoisted.store.hasPermission.mockReturnValue(true);
  });

  // ------------------------------------------------------------------------
  it('已登录访问需鉴权页面（/assets）→ 放行', async () => {
    loginAs({ id: 2, username: 'bob', role: 'user' }, ['assets:view']);
    hoisted.store.hasPermission.mockImplementation((perm) => ['assets:view'].includes(perm));

    await router.push('/assets');

    expect(router.currentRoute.value.path).toBe('/assets');
    expect(router.currentRoute.value.name).toBe('Assets');
    // 会话已存在，不应重复拉取用户
    expect(hoisted.store.fetchUser).not.toHaveBeenCalled();
  });

  // ------------------------------------------------------------------------
  it('未登录访问需鉴权页面 → 重定向到 /login 并携带 redirect 参数', async () => {
    hoisted.store.fetchUser.mockRejectedValue(new Error('401'));

    await router.push('/transfers');

    expect(router.currentRoute.value.path).toBe('/login');
    expect(router.currentRoute.value.query.redirect).toBe('/transfers');
    expect(hoisted.store.fetchUser).toHaveBeenCalledTimes(1);
  });

  // ------------------------------------------------------------------------
  it('未登录访问 /login → 放行（不产生死循环）', async () => {
    // 先停在一个受保护页面上，再登出访问 /login，确保不是重复导航
    await parkAt('/dashboard');
    logout();

    await router.push('/login');

    expect(router.currentRoute.value.path).toBe('/login');
    // 登录页不应触发用户拉取
    expect(hoisted.store.fetchUser).not.toHaveBeenCalled();
  });

  // ------------------------------------------------------------------------
  it('已登录访问 /login → 重定向到 /（避免重复登录）', async () => {
    await parkAt('/assets', ['assets:view']);
    loginAs({ id: 2, username: 'bob', role: 'user' }, ['assets:view']);

    await router.push('/login');

    // '/' 会 redirect 到 /dashboard
    expect(router.currentRoute.value.path).toBe('/dashboard');
  });

  // ------------------------------------------------------------------------
  it('未登录但 fetchUser 成功时 → 放行（刷新页面场景）', async () => {
    hoisted.store.fetchUser.mockImplementation(async () => {
      loginAs({ id: 3, username: 'carol', role: 'user' }, ['repairs:view']);
      hoisted.store.hasPermission.mockImplementation((perm) => ['repairs:view'].includes(perm));
    });

    await router.push('/repairs');

    expect(router.currentRoute.value.path).toBe('/repairs');
    expect(hoisted.store.fetchUser).toHaveBeenCalledTimes(1);
  });

  // ------------------------------------------------------------------------
  it('管理员页面（requiresAdmin）非管理员访问 → 拦截到 /dashboard', async () => {
    loginAs({ id: 2, username: 'bob', role: 'user' }, ['*']);

    // /permissions 是 requiresAdmin 页面（/users 走的是细粒度 permission）
    await router.push('/permissions');

    expect(router.currentRoute.value.path).toBe('/dashboard');
    expect(hoisted.message.warning).toHaveBeenCalledWith('无权限访问该页面');
  });

  // ------------------------------------------------------------------------
  it('管理员页面（requiresAdmin）管理员访问 → 放行', async () => {
    loginAs({ id: 1, username: 'root', role: 'admin' }, ['*']);

    await router.push('/settings');

    expect(router.currentRoute.value.path).toBe('/settings');
    expect(hoisted.message.warning).not.toHaveBeenCalled();
  });

  // ------------------------------------------------------------------------
  it('细粒度权限不足 → 拦截到 /dashboard', async () => {
    loginAs({ id: 2, username: 'bob', role: 'user' }, ['assets:view']);
    hoisted.store.hasPermission.mockImplementation((perm) => ['assets:view'].includes(perm));

    await router.push('/logs'); // 需要 logs:view

    expect(router.currentRoute.value.path).toBe('/dashboard');
    expect(hoisted.store.hasPermission).toHaveBeenCalledWith('logs:view');
    expect(hoisted.message.warning).toHaveBeenCalledWith('无权限访问该页面');
  });
});
