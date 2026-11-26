import { Router } from 'express';
import { ah } from '../asyncHandler.js';
import db from '../db.js';
import { auth, requireRole, requirePermission, hashPassword } from './auth.js';
import { getAllRoleKeys } from '../rbac.js';
import { validatePasswordStrength } from '../password.js';

const router = Router();

router.get('/categories', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY id').all());
});

router.post('/categories', auth, requirePermission('categories:manage'), (req, res) => {
  const { name, code, depreciation_rate, useful_life } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: '类别名称不能为空' });
  }
  // code 有 UNIQUE 约束：未提供时自动生成唯一编码，避免空串冲突导致 500
  const finalCode = code && String(code).trim()
    ? String(code).trim()
    : 'CAT' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 900 + 100);
  const info = db.prepare('INSERT INTO categories (name, code, depreciation_rate, useful_life) VALUES (?, ?, ?, ?)')
    .run(name, finalCode, depreciation_rate || 0, useful_life || 0);
  res.json({ id: info.lastInsertRowid });
});

router.put('/categories/:id', auth, requirePermission('categories:manage'), (req, res) => {
  const { name, code, depreciation_rate, useful_life } = req.body;
  const fields = [];
  const values = [];
  if (name !== undefined) { fields.push('name=?'); values.push(name); }
  if (code !== undefined) { fields.push('code=?'); values.push(code); }
  if (depreciation_rate !== undefined) { fields.push('depreciation_rate=?'); values.push(depreciation_rate); }
  if (useful_life !== undefined) { fields.push('useful_life=?'); values.push(useful_life); }
  if (!fields.length) return res.status(400).json({ error: '没有需要更新的字段' });
  values.push(req.params.id);
  db.prepare(`UPDATE categories SET ${fields.join(', ')} WHERE id=?`).run(...values);
  res.json({ success: true });
});

router.delete('/categories/:id', auth, requirePermission('categories:manage'), (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.get('/suppliers', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM suppliers ORDER BY id').all());
});

router.post('/suppliers', auth, requirePermission('suppliers:manage'), (req, res) => {
  const { name, contact, phone, address } = req.body;
  const info = db.prepare('INSERT INTO suppliers (name, contact, phone, address) VALUES (?, ?, ?, ?)')
    .run(name, contact || '', phone || '', address || '');
  res.json({ id: info.lastInsertRowid });
});

router.put('/suppliers/:id', auth, requirePermission('suppliers:manage'), (req, res) => {
  const { name, contact, phone, address } = req.body;
  const fields = [];
  const values = [];
  if (name !== undefined) { fields.push('name=?'); values.push(name); }
  if (contact !== undefined) { fields.push('contact=?'); values.push(contact); }
  if (phone !== undefined) { fields.push('phone=?'); values.push(phone); }
  if (address !== undefined) { fields.push('address=?'); values.push(address); }
  if (!fields.length) return res.status(400).json({ error: '没有需要更新的字段' });
  values.push(req.params.id);
  db.prepare(`UPDATE suppliers SET ${fields.join(', ')} WHERE id=?`).run(...values);
  res.json({ success: true });
});

router.delete('/suppliers/:id', auth, requirePermission('suppliers:manage'), (req, res) => {
  db.prepare('DELETE FROM suppliers WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.get('/locations', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM locations ORDER BY id').all());
});

router.post('/locations', auth, requirePermission('locations:manage'), (req, res) => {
  const { name, description } = req.body;
  const info = db.prepare('INSERT INTO locations (name, description) VALUES (?, ?)').run(name, description || '');
  res.json({ id: info.lastInsertRowid });
});

router.put('/locations/:id', auth, requirePermission('locations:manage'), (req, res) => {
  const { name, description } = req.body;
  const fields = [];
  const values = [];
  if (name !== undefined) { fields.push('name=?'); values.push(name); }
  if (description !== undefined) { fields.push('description=?'); values.push(description); }
  if (!fields.length) return res.status(400).json({ error: '没有需要更新的字段' });
  values.push(req.params.id);
  db.prepare(`UPDATE locations SET ${fields.join(', ')} WHERE id=?`).run(...values);
  res.json({ success: true });
});

router.delete('/locations/:id', auth, requirePermission('locations:manage'), (req, res) => {
  db.prepare('DELETE FROM locations WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.get('/users', auth, (req, res) => {
  const users = db.prepare('SELECT id, username, real_name, role, phone, department_id, created_at FROM users WHERE deleted_at IS NULL').all();
  res.json(users);
});

router.post('/users', auth, requireRole('admin'), ah(async (req, res) => {
  const { username, password, real_name, role, phone, department_id } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码不能为空' });
  }
  const pwdError = validatePasswordStrength(password);
  if (pwdError) {
    return res.status(400).json({ error: pwdError });
  }
  if (process.env.NODE_ENV === 'production' && String(username).startsWith('audit_')) {
    return res.status(400).json({ error: '生产环境禁止创建测试前缀（audit_）账号' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(400).json({ error: '用户名已存在' });
  }
  const hashedPassword = await hashPassword(password);
  const info = db.prepare('INSERT INTO users (username, password, real_name, role, phone, department_id) VALUES (?, ?, ?, ?, ?, ?)')
    .run(username, hashedPassword, real_name, role || 'user', phone || '', department_id || null);
  res.json({ id: info.lastInsertRowid });
}));

router.put('/users/:id', auth, requireRole('admin'), ah(async (req, res) => {
  try {
    const { username, real_name, role, phone, department_id, password } = req.body;
    // 部分更新：仅修改提供的字段，避免缺省字段触发 NOT NULL / 覆盖已有数据
    const fields = [];
    const values = [];
    if (username !== undefined) {
      const u = String(username).trim();
      if (!/^[A-Za-z0-9_.-]{3,30}$/.test(u)) return res.status(400).json({ error: '用户名须为 3-30 位字母、数字、点、下划线或连字符' });
      const dup = db.prepare('SELECT id FROM users WHERE username = ? AND id <> ?').get(u, req.params.id);
      if (dup) return res.status(400).json({ error: '用户名已被占用' });
      fields.push('username=?'); values.push(u);
    }
    if (real_name !== undefined) { fields.push('real_name=?'); values.push(real_name); }
    if (role !== undefined) {
      // 角色键须存在于 rbac.js 的内置角色或系统自定义角色中（原白名单遗漏 manager、且含不存在的 user）
      if (!getAllRoleKeys().includes(role)) {
        return res.status(400).json({ error: '无效的角色值' });
      }
      fields.push('role=?'); values.push(role);
    }
    if (phone !== undefined) { fields.push('phone=?'); values.push(phone); }
    if (department_id !== undefined) { fields.push('department_id=?'); values.push(department_id); }
    if (password !== undefined) {
      const pwdError = validatePasswordStrength(password);
      if (pwdError) {
        return res.status(400).json({ error: pwdError });
      }
      const hashedPassword = await hashPassword(password);
      fields.push('password=?'); values.push(hashedPassword);
    }
    if (!fields.length) return res.status(400).json({ error: '没有需要更新的字段' });
    values.push(req.params.id);
    db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id=?`).run(...values);
    res.json({ success: true });
  } catch (e) {
    console.error('[users:update]', e.message);
    res.status(500).json({ error: '更新用户失败' });
  }
}));

router.delete('/users/:id', auth, requireRole('admin'), (req, res) => {
  if (parseInt(req.params.id) === req.user.id) {
    return res.status(400).json({ error: '不能删除自己的账号' });
  }
  const info = db.prepare("UPDATE users SET deleted_at = datetime('now','localtime') WHERE id = ? AND deleted_at IS NULL").run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: '用户不存在或已删除' });
  res.json({ success: true });
});

export default router;
