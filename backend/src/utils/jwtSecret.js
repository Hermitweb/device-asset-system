import crypto from 'crypto';

/**
 * 生成随机的 JWT Secret (64 字符十六进制)
 * @returns {string} 64-char hex string
 */
export function generateSecret() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * 验证 JWT Secret 有效性
 * @param {string} secret - JWT Secret
 * @returns {boolean} 是否有效
 */
export function validateSecret(secret) {
  if (!secret || typeof secret !== 'string') return false;
  if (secret.length < 32) return false;
  return /^[a-zA-Z0-9]+$/.test(secret);
}
