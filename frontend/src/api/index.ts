import axios, { AxiosError } from 'axios';
import type { InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import { ElMessage } from 'element-plus';

interface ApiErrorData {
  error?: string;
}

/**
 * 全局 Axios 实例
 *
 * 安全要点：
 * 1. withCredentials: true —— 所有请求自动携带 HttpOnly Cookie（das_token），
 *    前端不读取、不存储令牌。
 * 2. 移除所有从 localStorage 读取 token 并注入 Authorization 头的逻辑，
 *    避免令牌暴露给 XSS 与 JS 上下文。
 * 3. 响应拦截器在收到 401 时静默用 /api/auth/refresh 刷新一次并重试原请求，
 *    刷新失败则清空会话并跳转登录页。
 */
// API 基址优先取部署期 config.js 中的 API_BASE（部署后改文件即可，无需重新构建），
// 未配置时回退到同源 '/api'（由 Nginx 等反向代理转发到后端）。
const runtimeBase = (typeof window !== 'undefined' && window.__APP_CONFIG__?.API_BASE) || '/api';
const api = axios.create({
  baseURL: runtimeBase,
  timeout: 30000,
  withCredentials: true
});

/** 是否正在刷新令牌，避免并发 401 触发多次刷新 */
let isRefreshing = false;

/**
 * 处理令牌失效：清空会话并跳转登录页。
 * 使用动态 import 规避与 router / store 的循环依赖。
 */
async function handleUnauthorized(): Promise<void> {
  try {
    const { useAuthStore } = await import('../stores/auth');
    useAuthStore().clearSession();
    const { default: router } = await import('../router');
    if (router.currentRoute.value.path !== '/login') {
      router.push('/login');
    }
  } catch (err) {
    console.error('handleUnauthorized failed', err);
  }
}

interface AugmentedInternalAxiosRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

api.interceptors.request.use((config: AugmentedInternalAxiosRequestConfig) => {
  // 凭证通过 HttpOnly Cookie 自动携带，无需手动注入 Authorization 头
  return config;
});

api.interceptors.response.use(
  (response: AxiosResponse) => response.data,
  async (error: AxiosError) => {
    const original = error.config as AugmentedInternalAxiosRequestConfig | undefined;
    const status = error.response?.status;
    const url = (original?.url as string) || '';

    // 刷新 / 登录 / 登出 自身失败：直接清理会话，不再尝试刷新，避免死循环。
    // 注意 /auth/me 不在此列：access 令牌仅 15 分钟，页面刷新后首个 /auth/me
    // 返回 401 时必须先尝试用 7 天刷新令牌静默续期，否则用户会在每次刷新页面后被踢回登录页。
    const isAuthEndpoint = url.includes('/auth/refresh') || url.includes('/auth/login') || url.includes('/auth/logout');
    if (status === 401 && isAuthEndpoint) {
      await handleUnauthorized();
      const msg = ((error.response?.data as ApiErrorData)?.error) || '登录已失效，请重新登录';
      ElMessage.error(msg);
      return Promise.reject(error);
    }

    // 其余接口（含 /auth/me）401：尝试静默刷新一次并重试（仅一次，_retry 防死循环）
    if (status === 401 && !original?._retry) {
      if (!original) return Promise.reject(error);
      original._retry = true;
      if (isRefreshing) {
        // 已有刷新在途，简单重试原请求（此时 Cookie 通常已刷新）
        return api(original as any);
      }
      isRefreshing = true;
      try {
        await api.post('/auth/refresh');
        isRefreshing = false;
        return api(original as any);
      } catch (refreshErr) {
        isRefreshing = false;
        await handleUnauthorized();
        return Promise.reject(refreshErr);
      }
    }

    if (status !== 401) {
      const msg = (error.response?.data as { error?: string })?.error || error.message || '请求失败';
      ElMessage.error(msg);
    }
    return Promise.reject(error);
  }
);

export default api;
