import { Router, Request, Response, NextFunction } from 'express';
import ah from '../asyncHandler.js';
import db from '../db.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { logSecurity, SEC_EVENTS } from '../audit.js';
import { randomBytes } from 'crypto';
import { getCurrentDb } from '../dbManager.js';
import { resolvePermissions } from '../rbac.js';
import { generateSecret, validateSecret } from '../utils/jwtSecret.js';
import { getConfig } from '../configCenter.js';
import { User, UserRole } from '../shared/types/index.js';

const NODE_ENV = process.env.NODE_ENV || 'development';
const JWT_ISSUER = process.env.JWT_ISSUER || 'device-asset-system';
const JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'device-asset-system-client';

// F-01: JWT Secret 必须来自环境变量且为强随机密钥。
// 首次启动若未配置则自动生成并打印至控制台 (要求手动保存)。
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || !validateSecret(JWT_SECRET)) {
  if (NODE_ENV === 'production') {
    throw new Error(
      '[FATAL] 未配置有效的 JWT_SECRET 环境变量，生产环境拒绝启动。请通过环境变量设置 >=32 字节的强随机密钥。'
    );
  }
  JWT_SECRET = generateSecret();
  console.warn('');
  console.warn('❗ ❗ ❗ SECURITY ALERT: JWT Secret Configuration Required ❗ ❗ ❗');
  console.warn('⚠️  未找到有效的 JWT_SECRET 环境变量');
  console.warn(`🔑 已自动生成临时密钥：${JWT_SECRET}`);
  console.warn('💾 警告：请将此密钥保存到 .env 文件中！每次重启将生成新密钥');
  console.warn('⚙️  设置方式：在根目录创建 .env 文件，添加 JWT_SECRET=<上面的密钥>');
  console.warn('');
}

// JWT 有效期配置
const ACCESS_TTL = process.env.JWT_ACCESS_TTL || process.env.JWT_EXPIRES_IN || '15m';
const REFRESH_TTL = process.env.JWT_REFRESH_TTL || '7d';
const COOKIE_SECURE = NODE_ENV === 'production';

// 登录频率限制器
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: '登录尝试过于频繁，请 15 分钟后再试' },
  standardHeaders: true,
  legacyHeaders: false,
});

const router = Router();

// ========== Cookie 解析工具 ==========
export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  
  return out;
}

// ========== 令牌黑名单（登出/作废后使 JWT 失效）==========
type BlacklistRecord = {
  jti: string;
  exp?: number;
};

function getBL() {
  return getCurrentDb() || db;
}

function pruneBlacklist() {
  try {
    getBL().prepare('DELETE FROM token_blacklist WHERE exp IS NOT NULL AND exp < ?').run(Math.floor(Date.now() / 1000));
  } catch {}
}

pruneBlacklist();

function isBlacklisted(jti: string | null | undefined): boolean {
  if (!jti) return false;
  try {
    const r = getBL().prepare('SELECT jti FROM token_blacklist WHERE jti = ?').get(jti) as BlacklistRecord | undefined;
    return !!r;
  } catch {
    return false;
  }
}

function blacklist(jti: string | null | undefined, exp?: number | string) {
  if (!jti) return;
  try {
    const expSec = typeof exp === 'number' ? exp : Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7;
    getBL().prepare('INSERT OR IGNORE INTO token_blacklist (jti, exp) VALUES (?, ?)').run(jti, expSec);
  } catch {}
}

// ========== TTL 解析工具 ==========
function parseTtlToMs(ttl: string | number): number {
  if (typeof ttl === 'number') return ttl;
  
  const s = String(ttl).trim();
  const m = s.match(/^(\d+)\s*(s|m|h|d)?$/);
  if (!m) return 15 * 60 * 1000;
  
  const n = parseInt(m[1], 10);
  const unit = m[2] || 's';
  const mult = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 }[unit];
  return n * mult;
}

const ACCESS_MS = parseTtlToMs(ACCESS_TTL);
const REFRESH_MS = parseTtlToMs(REFRESH_TTL);

// ========== Cookie 选项配置 ==========
function cookieOpts(maxAge: number, path?: string) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: COOKIE_SECURE,
    path: path || '/',
    maxAge
  };
}

// ========== JWT Token 签名工具 ==========
interface JwtPayload {
  id: number;
  username: string;
  role: string;
  type: 'access' | 'refresh';
  jti: string;
}

function signToken(user: User, type: 'access' | 'refresh', ttl: string | number) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, type, jti: randomBytes(16).toString('hex') },
    JWT_SECRET,
    { expiresIn: ttl, algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE }
  );
}

// ========== 密码哈希工具 ==========
export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS || '12'));
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  
  // 仅接受 bcrypt 哈希；不再兼容明文存储（启动期迁移已将所有明文密码统一哈希）
  if (hash.startsWith('$2') || hash.startsWith('$bcrypt')) {
    return await bcrypt.compare(password, hash);
  }
  
  return false;
}

// ========== Token 提取器 ==========
function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7);
  }
  
  const cookies = req.cookies || parseCookies(req);
  if (cookies.das_token) return cookies.das_token;
  
  return null;
}

// ========== 认证中间件 ==========
export function auth(req: Request, res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: '未授权，请先登录' });
  }
  
  try {
    const payload = jwt.verify(token, JWT_SECRET, { 
      algorithms: ['HS256'], 
      issuer: JWT_ISSUER, 
      audience: JWT_AUDIENCE 
    }) as JwtPayload;
    
    if (payload.type && payload.type !== 'access') {
      return res.status(401).json({ error: '令牌类型错误' });
    }
    
    if (isBlacklisted(payload.jti)) {
      logSecurity(SEC_EVENTS.TOKEN_INVALID, req, '使用已登出的黑名单令牌访问', payload.id, payload.username);
      return res.status(401).json({ error: '登录已失效，请重新登录' });
    }
    
    req.user = payload;
    next();
  } catch (e) {
    if (e.name === 'TokenExpiredError') {
      logSecurity(SEC_EVENTS.TOKEN_INVALID, req, '令牌已过期');
      return res.status(401).json({ error: '登录已过期，请重新登录' });
    }
    
    logSecurity(SEC_EVENTS.TOKEN_INVALID, req, '令牌无效/伪造：' + e.name);
    res.status(401).json({ error: '令牌无效' });
  }
}

// ========== 角色权限检查中间件 ==========
// 超级角色键来自运行配置 security.superRole（默认 admin），requireRole 始终放行超级角色
const superRole = (): string => getConfig('security.superRole') || 'admin';

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: '未授权' });
    }

    if (roles.includes(req.user.role) || req.user.role === superRole()) {
      return next();
    }

    logSecurity(SEC_EVENTS.FORBIDDEN, req, '角色不足：' + JSON.stringify(roles), req.user.id, req.user.username);
    return res.status(403).json({ error: '权限不足' });
  };
}

// 基于后端权限模型的细粒度鉴权（替代前端 localStorage 假校验）
export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: '未授权' });
    }

    if (req.user.role === superRole()) return next();
    
    const perms = resolvePermissions(req.user.role);
    if (perms.includes('*') || perms.includes(permission)) return next();
    
    logSecurity(SEC_EVENTS.FORBIDDEN, req, '缺少权限：' + permission, req.user.id, req.user.username);
    return res.status(403).json({ error: '权限不足' });
  };
}

// ========== 登录失败锁定机制 ==========
const LOGIN_LOCK_LIMIT = 5;
const LOGIN_LOCK_MS = 10 * 60 * 1000;

interface LoginFailRecord {
  count: number;
  lockUntil: number;
}

const loginFailMap = new Map<string, LoginFailRecord>();

function isLoginLocked(username: string): boolean {
  const rec = loginFailMap.get(username);
  return !!(rec && rec.lockUntil && Date.now() < rec.lockUntil);
}

function recordLoginFail(username: string) {
  const rec = loginFailMap.get(username) || { count: 0, lockUntil: 0 };
  rec.count += 1;
  if (rec.count >= LOGIN_LOCK_LIMIT) {
    rec.lockUntil = Date.now() + LOGIN_LOCK_MS;
    rec.count = 0;
  }
  loginFailMap.set(username, rec);
}

// ========== 路由处理 ==========

// 登录接口
router.post('/login', loginLimiter, ah(async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: '用户名和密码不能为空' });
    }

    if (isLoginLocked(username)) {
      logSecurity(SEC_EVENTS.LOGIN_FAIL, req, '账号锁定期间尝试登录：' + username);
      return res.status(429).json({ error: '失败次数过多，账号已临时锁定，请 10 分钟后重试' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ? AND deleted_at IS NULL').get(username) as User | undefined;
    if (!user) {
      recordLoginFail(username);
      logSecurity(SEC_EVENTS.LOGIN_FAIL, req, '用户不存在：' + username);
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const isValid = await verifyPassword(password, user.password);
    if (!isValid) {
      recordLoginFail(username);
      logSecurity(SEC_EVENTS.LOGIN_FAIL, req, '密码错误', user.id, username);
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    loginFailMap.delete(username);

    if (user.status === 'disabled') {
      logSecurity(SEC_EVENTS.LOGIN_FAIL, req, '禁用账号尝试登录', user.id, username);
      return res.status(403).json({ error: '账号已被禁用，请联系管理员' });
    }

    const perms = resolvePermissions(user.role);
    const accessToken = signToken(user, 'access', ACCESS_TTL);
    const refreshToken = signToken(user, 'refresh', REFRESH_TTL);

    res.cookie('das_token', accessToken, cookieOpts(ACCESS_MS, '/'));
    res.cookie('das_refresh', refreshToken, cookieOpts(REFRESH_MS, '/auth'));
    logSecurity(SEC_EVENTS.LOGIN_SUCCESS, req, '登录成功', user.id, user.username);

    res.json({
      token: accessToken,
      user: {
        id: user.id,
        username: user.username,
        real_name: user.real_name,
        role: user.role,
        isSuper: user.role === superRole(),
        force_pwd_change: !!user.force_pwd_change,
        permissions: perms
      }
    });
  } catch (e) {
    console.error('Login error:', e.message);
    res.status(500).json({ error: '服务器错误，请稍后重试' });
  }
}));

// Token 刷新接口
router.post('/refresh', (req: Request, res: Response) => {
  const cookies = req.cookies || parseCookies(req);
  const refreshToken = cookies.das_refresh;
  if (!refreshToken) {
    return res.status(401).json({ error: '无刷新令牌，请重新登录' });
  }
  
  let payload: JwtPayload;
  try {
    payload = jwt.verify(refreshToken, JWT_SECRET, { 
      algorithms: ['HS256'], 
      issuer: JWT_ISSUER, 
      audience: JWT_AUDIENCE 
    }) as JwtPayload;
  } catch {
    return res.status(401).json({ error: '刷新令牌无效，请重新登录' });
  }
  
  if (payload.type !== 'refresh') {
    return res.status(401).json({ error: '令牌类型错误' });
  }
  
  if (isBlacklisted(payload.jti)) {
    return res.status(401).json({ error: '刷新令牌已失效，请重新登录' });
  }
  
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(payload.id) as User | undefined;
  if (!user || user.status === 'disabled') {
    return res.status(401).json({ error: '用户不存在或已禁用' });
  }
  
  const newAccess = signToken(user, 'access', ACCESS_TTL);
  res.cookie('das_token', newAccess, cookieOpts(ACCESS_MS, '/'));
  res.json({
    success: true,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      isSuper: user.role === superRole(),
      force_pwd_change: !!user.force_pwd_change
    }
  });
});

// 登出接口
router.post('/logout', (req: Request, res: Response) => {
  const cookies = req.cookies || parseCookies(req);
  for (const key of ['das_token', 'das_refresh'] as const) {
    const t = cookies[key];
    if (t) {
      try {
        const p = jwt.decode(t) as JwtPayload | null;
        if (p && p.jti) blacklist(p.jti, p.exp);
      } catch {}
    }
  }
  
  res.clearCookie('das_token', { path: '/' });
  res.clearCookie('das_refresh', { path: '/auth' });
  logSecurity(SEC_EVENTS.LOGOUT, req, '用户登出', req.user?.id ?? null, req.user?.username ?? null);
  res.json({ success: true });
});

// 获取当前用户信息
router.get('/me', auth, (req: Request, res: Response) => {
  try {
    const d = getCurrentDb() || db;
    const user = d.prepare('SELECT id, username, role, department_id, force_pwd_change FROM users WHERE id = ? AND deleted_at IS NULL').get(req.user.id) as User | undefined;
    
    if (!user) {
      return res.status(404).json({ error: '用户不存在' });
    }
    
    const permissions = resolvePermissions(user.role);
    res.json({
      id: user.id,
      username: user.username,
      role: user.role,
      isSuper: user.role === superRole(),
      department_id: user.department_id,
      force_pwd_change: !!user.force_pwd_change,
      status: 'active',
      permissions
    });
  } catch (e) {
    console.error('[auth/me] error:', e.message, e.stack);
    res.status(500).json({ error: e.message });
  }
});

export default router;
