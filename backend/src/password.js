// 密码复杂度统一校验：长度与字母数字要求由运行配置决定（默认 ≥8 位且同时包含字母与数字）。
// 初始种子密码 admin123 不经过此校验（首登强制改密兜底）；
// 所有经 API 设置/修改的密码（创建用户、管理员重置、自助修改）必须满足。
import { getConfig } from './configCenter.js';

export function validatePasswordStrength(pw) {
  const minLength = getConfig('security.passwordMinLength');
  const requireAlnum = getConfig('security.passwordRequireAlnum');
  if (typeof pw !== 'string' || pw.length < minLength) return `密码长度不能少于 ${minLength} 位`;
  if (requireAlnum && (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw))) return '密码必须同时包含字母和数字';
  return null;
}
