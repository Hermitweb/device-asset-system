import { Router } from 'express';
import db from '../db.js';
import { auth, requireRole } from './auth.js';
import { DEFAULT_ROLES, ALL_PERMISSIONS, hasPermission, resolvePermissions } from '../rbac.js';

const router = Router();

router.get('/definitions', auth, (req, res) => {
  res.json({
    permissions: ALL_PERMISSIONS,
    defaultRoles: DEFAULT_ROLES
  });
});

router.get('/roles', auth, (req, res) => {
  const cfg = db.prepare("SELECT value FROM system_configs WHERE [key] = 'role_permissions'").get();
  let roles;
  try {
    roles = cfg ? JSON.parse(cfg.value) : {};
  } catch {
    roles = {};
  }
  const merged = { ...DEFAULT_ROLES, ...roles };
  res.json(merged);
});

router.put('/roles/:roleKey', auth, requireRole('admin'), (req, res) => {
  const roleKey = req.params.roleKey;
  const { name, description, permissions } = req.body;
  if (!roleKey) return res.status(400).json({ error: '角色标识不能为空' });
  if (!name) return res.status(400).json({ error: '角色名称不能为空' });
  if (!Array.isArray(permissions)) return res.status(400).json({ error: '权限必须是数组' });
  const cfg = db.prepare("SELECT value FROM system_configs WHERE [key] = 'role_permissions'").get();
  let roles;
  try { roles = cfg ? JSON.parse(cfg.value) : {}; } catch { roles = {}; }
  roles[roleKey] = { name, description: description || '', permissions };
  const sql = db.prepare("INSERT INTO system_configs ([key], value, updated_at) VALUES (?, ?, datetime('now','localtime')) ON CONFLICT([key]) DO UPDATE SET value=excluded.value, updated_at=datetime('now','localtime')");
  sql.run('role_permissions', JSON.stringify(roles));
  res.json({ success: true });
});

router.delete('/roles/:roleKey', auth, requireRole('admin'), (req, res) => {
  const roleKey = req.params.roleKey;
  if (['admin', 'user', 'manager', 'operator', 'viewer'].includes(roleKey)) {
    return res.status(400).json({ error: '系统内置角色不能删除' });
  }
  const cfg = db.prepare("SELECT value FROM system_configs WHERE [key] = 'role_permissions'").get();
  let roles;
  try { roles = cfg ? JSON.parse(cfg.value) : {}; } catch { roles = {}; }
  delete roles[roleKey];
  const sql = db.prepare("INSERT INTO system_configs ([key], value, updated_at) VALUES (?, ?, datetime('now','localtime')) ON CONFLICT([key]) DO UPDATE SET value=excluded.value, updated_at=datetime('now','localtime')");
  sql.run('role_permissions', JSON.stringify(roles));
  res.json({ success: true });
});

router.get('/user-permissions', auth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  if (user.role === 'admin') {
    return res.json({ role: user.role, role_name: '系统管理员', permissions: ['*'] });
  }
  const perms = resolvePermissions(user.role);
  const roleName = (DEFAULT_ROLES[user.role] && DEFAULT_ROLES[user.role].name) || user.role;
  res.json({ role: user.role, role_name: roleName, permissions: perms });
});

router.post('/check', auth, (req, res) => {
  const { permission } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  if (user.role === 'admin') return res.json({ allowed: true });
  const perms = resolvePermissions(user.role);
  res.json({ allowed: hasPermission(user.role, perms, permission) });
});

export { hasPermission };
export default router;
