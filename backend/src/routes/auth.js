import { Router } from 'express';
import db from '../db.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { getCurrentDb } from '../dbManager.js';

const JWT_SECRET = process.env.JWT_SECRET || 'device-asset-system-secret-key-2026-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '10');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: '登录尝试过于频繁，请15分钟后再试' },
  standardHeaders: true,
  legacyHeaders: false,
});

const router = Router();

export async function hashPassword(password) {
  return await bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password, hash) {
  if (!hash) return false;
  if (hash.startsWith('$2') || hash.startsWith('$bcrypt')) {
    return await bcrypt.compare(password, hash);
  }
  return password === hash;
}

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: '用户名和密码不能为空' });
    }
    
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }
    
    const isValid = await verifyPassword(password, user.password);
    if (!isValid) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }
    
    if (user.status === 'disabled') {
      return res.status(403).json({ error: '账号已被禁用，请联系管理员' });
    }
    
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
    
    const ip = req.ip || req.connection.remoteAddress;
    try {
      const existing = db.prepare('SELECT * FROM system_configs WHERE key = ?').get(`login_attempts_${username}`);
      if (existing) {
        db.prepare('DELETE FROM system_configs WHERE key = ?').run(`login_attempts_${username}`);
      }
    } catch {}
    
    res.json({
      token,
      user: { id: user.id, username: user.username, real_name: user.real_name, role: user.role }
    });
  } catch (e) {
    console.error('Login error:', e.message);
    res.status(500).json({ error: '服务器错误，请稍后重试' });
  }
});

export function auth(req, res, next) {
  let token = null;
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    token = header.slice(7);
  }
  
  if (!token) {
    return res.status(401).json({ error: '未授权，请先登录' });
  }
  
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    if (e.name === 'TokenExpiredError') {
      return res.status(401).json({ error: '登录已过期，请重新登录' });
    }
    res.status(401).json({ error: '令牌无效' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: '未授权' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: '权限不足' });
    }
    next();
  };
}

router.get('/me', auth, async (req, res) => {
  try {
    const db = getCurrentDb();
    if (!db) {
      console.error('[auth/me] getCurrentDb returned null');
      return res.status(500).json({ error: '数据库未连接' });
    }
    const user = db.prepare("SELECT id, username, role, department_id FROM users WHERE id = ?").get(req.user.id);
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }
    let permissions = ['*'];
    if (user.role !== 'admin') {
      try {
        const permCfg = db.prepare("SELECT value FROM system_configs WHERE [key] = ?").get(`permissions_${user.role}`);
        if (permCfg && permCfg.value) {
          const perms = JSON.parse(permCfg.value);
          permissions = perms.permissions || [];
        }
      } catch (e2) {
        console.warn('[auth/me] permissions load failed:', e2.message);
      }
    }
    res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      department_id: user.department_id,
      status: 'active',
      permissions
    });
  } catch (e) {
    console.error('[auth/me] error:', e.message, e.stack);
    res.status(500).json({ error: e.message });
  }
});

router.post('/logout', (req, res) => {
  res.json({ success: true });
});

export default router;