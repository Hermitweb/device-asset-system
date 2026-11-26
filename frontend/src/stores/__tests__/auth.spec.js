import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';

// ---------- 依赖模拟：必须在被测试模块导入之前注册 ----------
const hoisted = vi.hoisted(() => ({
  api: {
    get: vi.fn(),
    post: vi.fn()
  }
}));

vi.mock('../../api', () => ({
  default: hoisted.api
}));

import { useAuthStore } from '../auth';

/** 构造一个带有后端多余字段的 /auth/me 响应体 */
function buildMePayload(overrides = {}) {
  return {
    id: 7,
    username: 'alice',
    role: 'user',
    department_id: 3,
    real_name: '爱丽丝',
    force_pwd_change: true,
    permissions: ['assets:view', 'transfers:view'],
    // 后端可能回传的敏感字段，前端 state 不应持有
    password_hash: '$2b$10$abcdefghijklmnopqrstuv',
    email: 'alice@example.com',
    last_login_at: '2026-08-01T10:00:00Z',
    ...overrides
  };
}

describe('auth store', () => {
  let store;

  beforeEach(() => {
    setActivePinia(createPinia());
    store = useAuthStore();
    vi.clearAllMocks();
  });

  // ------------------------------------------------------------------
  // getters
  // ------------------------------------------------------------------
  describe('getters', () => {
    it('isAuthenticated：user 为 null 时 false，写入后为 true', () => {
      expect(store.isAuthenticated).toBe(false);
      store.user = { id: 1, username: 'bob', role: 'user' };
      expect(store.isAuthenticated).toBe(true);
    });

    it('isAdmin：role 为 admin 时 true，其它角色为 false', () => {
      expect(store.isAdmin).toBe(false);
      store.user = { id: 1, username: 'root', role: 'admin' };
      expect(store.isAdmin).toBe(true);
      store.user = { id: 2, username: 'bob', role: 'user' };
      expect(store.isAdmin).toBe(false);
    });

    it('isAdmin：后端按 security.superRole 下发的 isSuper 优先于 role 字面量', () => {
      // 超级角色键被改为 'super' 后，/auth/me 返回 isSuper: true
      store.user = { id: 3, username: 'boss', role: 'super', isSuper: true };
      expect(store.isAdmin).toBe(true);
      // 非 admin 角色但 isSuper 缺失（旧后端兼容场景）
      store.user = { id: 4, username: 'ops', role: 'operator' };
      expect(store.isAdmin).toBe(false);
    });
  });

  // ------------------------------------------------------------------
  // hasPermission
  // ------------------------------------------------------------------
  describe('hasPermission', () => {
    it('管理员恒为 true（即便 permissions 为空）', () => {
      store.user = { id: 1, username: 'root', role: 'admin' };
      store.permissions = [];
      expect(store.hasPermission('users:view')).toBe(true);
      expect(store.hasPermission('anything:anything')).toBe(true);
    });

    it("permissions 含 '*' 时为 true（非管理员）", () => {
      store.user = { id: 2, username: 'bob', role: 'user' };
      store.permissions = ['*'];
      expect(store.hasPermission('users:view')).toBe(true);
    });

    it('permissions 含指定 perm 时为 true', () => {
      store.user = { id: 2, username: 'bob', role: 'user' };
      store.permissions = ['assets:view', 'transfers:view'];
      expect(store.hasPermission('assets:view')).toBe(true);
    });

    it('不含 perm 且非管理员时为 false', () => {
      store.user = { id: 2, username: 'bob', role: 'user' };
      store.permissions = ['assets:view'];
      expect(store.hasPermission('users:view')).toBe(false);
    });

    it('perm 为空（undefined / \'\'）时返回 true', () => {
      store.user = { id: 2, username: 'bob', role: 'user' };
      store.permissions = [];
      expect(store.hasPermission()).toBe(true);
      expect(store.hasPermission('')).toBe(true);
    });
  });

  // ------------------------------------------------------------------
  // fetchUser
  // ------------------------------------------------------------------
  describe('fetchUser()', () => {
    it('成功：写入 user / permissions / forcePwdChange，且只保留白名单字段', async () => {
      const payload = buildMePayload();
      hoisted.api.get.mockResolvedValue(payload);

      const result = await store.fetchUser();

      expect(hoisted.api.get).toHaveBeenCalledWith('/auth/me');
      expect(result).toBe(payload);

      // 只保留白名单字段，password_hash / email / last_login_at 不应进入 state
      expect(Object.keys(store.user).sort()).toEqual([
        'department_id',
        'force_pwd_change',
        'id',
        'isSuper',
        'real_name',
        'role',
        'username'
      ]);
      expect(store.user).toEqual({
        id: 7,
        username: 'alice',
        role: 'user',
        isSuper: false,
        department_id: 3,
        real_name: '爱丽丝',
        force_pwd_change: true
      });
      expect(store.user.password_hash).toBeUndefined();
      expect(store.user.email).toBeUndefined();

      expect(store.permissions).toEqual(['assets:view', 'transfers:view']);
      expect(store.forcePwdChange).toBe(true);
      expect(store.isAuthenticated).toBe(true);
    });

    it('成功：缺失字段回退为 null / false，permissions 非数组时置空', async () => {
      hoisted.api.get.mockResolvedValue({
        id: 9,
        username: 'carol',
        role: 'user',
        permissions: 'not-an-array'
      });

      await store.fetchUser();

      expect(store.user).toEqual({
        id: 9,
        username: 'carol',
        role: 'user',
        isSuper: false,
        department_id: null,
        real_name: null,
        force_pwd_change: false
      });
      expect(store.permissions).toEqual([]);
      expect(store.forcePwdChange).toBe(false);
    });

    it('成功：透传后端 isSuper 标志（自定义超级角色键场景）', async () => {
      hoisted.api.get.mockResolvedValue(buildMePayload({ role: 'super', isSuper: true }));

      await store.fetchUser();

      expect(store.user.isSuper).toBe(true);
      expect(store.isAdmin).toBe(true);
    });

    it('401：清空会话并继续上抛错误（不能吞掉）', async () => {
      // 先建立会话
      store.user = { id: 7, username: 'alice', role: 'user', department_id: null, real_name: null, force_pwd_change: false };
      store.permissions = ['assets:view'];
      store.token = 'in-memory';
      expect(store.isAuthenticated).toBe(true);

      const err = Object.assign(new Error('Unauthorized'), { response: { status: 401 } });
      hoisted.api.get.mockRejectedValue(err);

      await expect(store.fetchUser()).rejects.toBe(err);

      // 会话被清空
      expect(store.user).toBeNull();
      expect(store.permissions).toEqual([]);
      expect(store.forcePwdChange).toBe(false);
      expect(store.token).toBe('');
      expect(store.isAuthenticated).toBe(false);
    });

    it('非 401（500）：不清空会话但仍上抛错误', async () => {
      store.user = { id: 7, username: 'alice', role: 'user', department_id: null, real_name: null, force_pwd_change: false };
      store.permissions = ['assets:view'];

      const err = Object.assign(new Error('Internal Server Error'), { response: { status: 500 } });
      hoisted.api.get.mockRejectedValue(err);

      await expect(store.fetchUser()).rejects.toBe(err);

      // 会话保持
      expect(store.user).not.toBeNull();
      expect(store.permissions).toEqual(['assets:view']);
    });

    it('网络异常（无 response）：不清空会话但上抛错误', async () => {
      store.user = { id: 7, username: 'alice', role: 'user', department_id: null, real_name: null, force_pwd_change: false };

      const err = new Error('Network Error');
      hoisted.api.get.mockRejectedValue(err);

      await expect(store.fetchUser()).rejects.toBe(err);
      expect(store.user).not.toBeNull();
    });
  });

  // ------------------------------------------------------------------
  // clearSession
  // ------------------------------------------------------------------
  describe('clearSession()', () => {
    it('重置全部会话字段，且不发起任何网络请求', () => {
      store.token = 'x';
      store.user = { id: 1, username: 'alice', role: 'admin' };
      store.permissions = ['*'];
      store.forcePwdChange = true;

      store.clearSession();

      expect(store.token).toBe('');
      expect(store.user).toBeNull();
      expect(store.permissions).toEqual([]);
      expect(store.forcePwdChange).toBe(false);
      expect(hoisted.api.post).not.toHaveBeenCalled();
      expect(hoisted.api.get).not.toHaveBeenCalled();
    });
  });

  // ------------------------------------------------------------------
  // logout
  // ------------------------------------------------------------------
  describe('logout()', () => {
    it('成功：调用登出接口并清空会话', async () => {
      store.user = { id: 7, username: 'alice', role: 'user' };
      store.permissions = ['assets:view'];
      hoisted.api.post.mockResolvedValue({ message: 'ok' });

      await store.logout();

      expect(hoisted.api.post).toHaveBeenCalledWith('/auth/logout');
      expect(store.user).toBeNull();
      expect(store.permissions).toEqual([]);
    });

    it('接口抛错：仍然清空会话（finally 分支）', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      store.user = { id: 7, username: 'alice', role: 'user' };
      store.permissions = ['assets:view'];
      store.forcePwdChange = true;

      const err = new Error('boom');
      hoisted.api.post.mockRejectedValue(err);

      await expect(store.logout()).resolves.toBeUndefined();

      expect(store.user).toBeNull();
      expect(store.permissions).toEqual([]);
      expect(store.forcePwdChange).toBe(false);
      expect(store.isAuthenticated).toBe(false);
      expect(errorSpy).toHaveBeenCalled();

      errorSpy.mockRestore();
    });
  });

  // ------------------------------------------------------------------
  // login
  // ------------------------------------------------------------------
  describe('login()', () => {
    it('登录成功后拉取用户信息建立会话，并返回登录响应体', async () => {
      const loginRes = { message: 'login ok' };
      hoisted.api.post.mockResolvedValue(loginRes);
      hoisted.api.get.mockResolvedValue(buildMePayload({ force_pwd_change: false }));

      const res = await store.login('alice', 'P@ssw0rd');

      expect(hoisted.api.post).toHaveBeenCalledWith('/auth/login', {
        username: 'alice',
        password: 'P@ssw0rd'
      });
      expect(res).toBe(loginRes);
      expect(store.isAuthenticated).toBe(true);
      expect(store.user.username).toBe('alice');
      expect(store.forcePwdChange).toBe(false);
    });

    it('登录失败时上抛错误且不建立会话', async () => {
      const err = Object.assign(new Error('用户名或密码错误'), { response: { status: 401 } });
      hoisted.api.post.mockRejectedValue(err);

      await expect(store.login('alice', 'wrong')).rejects.toBe(err);
      expect(store.isAuthenticated).toBe(false);
      expect(hoisted.api.get).not.toHaveBeenCalled();
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
});
