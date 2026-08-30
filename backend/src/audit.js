// P3-2 安全审计日志：独立记录 401/403/登录失败/敏感操作
// 写入 security_logs 表（见 init.js），供 /api/monitoring/security-logs 查询
import db from './db.js';
import { getCurrentDb } from './dbManager.js';

export function logSecurity(eventType, req, detail, userId = null, username = null) {
  try {
    const d = getCurrentDb() || db;
    const ip = req?.ip || req?.socket?.remoteAddress || '';
    const path = req?.originalUrl || req?.url || '';
    const method = req?.method || '';
    d.prepare(
      'INSERT INTO security_logs (event_type, user_id, username, ip, path, method, detail) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(eventType, userId, username, ip, path, method, detail || '');
  } catch (e) {
    // 审计日志失败不能影响主流程，仅打印
    console.warn('[audit] 安全日志写入失败:', e.message);
  }
}

// 常用事件类型常量
export const SEC_EVENTS = {
  LOGIN_FAIL: 'login_fail',
  LOGIN_SUCCESS: 'login_success',
  TOKEN_INVALID: 'token_invalid',
  FORBIDDEN: 'forbidden',
  LOGOUT: 'logout',
  SENSITIVE: 'sensitive',
};

export default logSecurity;
