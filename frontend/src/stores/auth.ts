/**
 * 认证状态仓库 (Pinia)
 *
 * 安全说明：本系统采用 HttpOnly Cookie 鉴权 (das_token / das_refresh),
 * 令牌仅由浏览器通过 Cookie 自动携带，前端 JS 永远无法读取，也绝不写入
 * localStorage / sessionStorage 等可被 XSS 窃取的位置。本 store 仅持有
 * 内存态的用户信息与权限，刷新页面后由 `fetchUser()` 从后端重新拉取。
 */
import { defineStore } from 'pinia';
import api from '../api';
import type { User, PermissionCode } from '../types';

/**
 * 认证 Store
 * @description 管理登录会话、用户信息与权限，所有令牌均存于 HttpOnly Cookie。
 */
export const useAuthStore = defineStore('auth', {
  state: () => ({
    /** 访问令牌 (仅内存占位，真实令牌在 HttpOnly Cookie 中，前端不接触) */
    token: '',
    /** 当前登录用户对象，结构来自 GET /api/auth/me */
    user: null as User | null,
    /** 权限字符串数组，admin 为 ['*'] */
    permissions: [] as PermissionCode[],
    /** 是否强制修改初始密码 */
    forcePwdChange: false
  }),

  getters: {
    /** 是否已建立会话 (user 存在即视为已登录) */
    isAuthenticated: (state): boolean => !!state.user,
    /**
     * 是否为超级管理员（管理员专属菜单/页面的显示依据）。
     * 判定来源：后端按运行配置 security.superRole 计算的 isSuper 标志；
     * role === 'admin' 仅作为旧会话/旧后端响应的兼容回退。
     * 部署后可在系统设置 → 运行配置中修改超级角色键，前端随下次 fetchUser 自动跟随。
     */
    isAdmin: (state): boolean => state.user?.isSuper === true || state.user?.role === 'admin'
  },

  actions: {
    /**
     * 从后端获取当前登录用户与权限。
     * @returns {Promise<Object>} /api/auth/me 响应体
     * @throws 当响应为 401 或网络异常时清空会话并上抛错误。
     */
    async fetchUser(): Promise<User> {
      try {
        const data = (await api.get('/auth/me')) as any;
        this.user = {
          id: data.id,
          username: data.username,
          role: data.role,
          isSuper: data.isSuper === true || data.role === 'admin',
          department_id: data.department_id ?? null,
          real_name: data.real_name ?? null,
          force_pwd_change: data.force_pwd_change ?? false
        } as User;
        this.permissions = Array.isArray(data.permissions) ? data.permissions : [];
        this.forcePwdChange = !!data.force_pwd_change;
        return data;
      } catch (err: any) {
        if (err?.response?.status === 401) {
          this.clearSession();
        }
        throw err;
      }
    },

    /**
     * 清空内存态会话 (不发送网络请求，不接触 Cookie)。
     * 用于 401 刷新失败或密码修改成功后重置前端状态。
     */
    clearSession() {
      this.token = '';
      this.user = null;
      this.permissions = [];
      this.forcePwdChange = false;
    },

    /**
     * 权限判定。
     * @param {PermissionCode} [perm] 需要的权限标识
     * @returns {boolean} 管理员 / 含 '*' / 含 perm 时为真
     */
    hasPermission(perm?: PermissionCode): boolean {
      if (this.isAdmin) return true;
      if (this.permissions.includes('*' as PermissionCode)) return true;
      if (!perm) return true;
      return this.permissions.includes(perm);
    },

    /**
     * 登出：调用后端清除 Cookie，并清空内存态。
     * 网络异常也会尽力清空本地状态，确保不会残留会话。
     */
    async logout(): Promise<void> {
      try {
        await api.post('/auth/logout');
      } catch (err) {
        // 即便登出接口失败，也继续清理前端会话
        console.error('logout request failed', err);
      } finally {
        this.clearSession();
      }
    },

    /**
     * 登录：调用后端登录接口，令牌由后端通过 HttpOnly Cookie 下发，
     * 前端不接触令牌，登录成功后直接拉取用户信息建立会话。
     * @param {string} username 用户名
     * @param {string} password 密码
     * @returns {Promise<User>} 用户信息
     */
    async login(username: string, password: string): Promise<User> {
      const res = await api.post('/auth/login', { username, password });
      await this.fetchUser();
      return res as any;
    }
  }
});

export default useAuthStore;
