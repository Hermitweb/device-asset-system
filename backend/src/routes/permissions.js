import { Router } from 'express';
import db from '../db.js';
import { auth, requireRole } from './auth.js';

const router = Router();

const DEFAULT_ROLES = {
  admin: {
    name: '系统管理员',
    description: '拥有系统所有权限',
    permissions: ['*']
  },
  manager: {
    name: '资产管理员',
    description: '负责资产全生命周期管理',
    permissions: [
      'assets:view', 'assets:create', 'assets:update', 'assets:delete',
      'assets:import', 'assets:export', 'assets:batch',
      'categories:view', 'categories:manage',
      'departments:view', 'departments:manage',
      'suppliers:view', 'suppliers:manage',
      'locations:view', 'locations:manage',
      'transfers:create', 'transfers:view',
      'repairs:create', 'repairs:view', 'repairs:update',
      'scraps:create', 'scraps:view',
      'inventory:create', 'inventory:execute', 'inventory:complete',
      'reports:view', 'reports:export',
      'users:view'
    ]
  },
  operator: {
    name: '操作员',
    description: '基础资产操作权限',
    permissions: [
      'assets:view', 'assets:create', 'assets:update',
      'transfers:view', 'transfers:create',
      'repairs:view', 'repairs:create',
      'scraps:view',
      'inventory:create', 'inventory:execute',
      'reports:view'
    ]
  },
  viewer: {
    name: '查看者',
    description: '只读权限',
    permissions: [
      'assets:view', 'categories:view', 'departments:view',
      'suppliers:view', 'locations:view', 'transfers:view',
      'repairs:view', 'scraps:view', 'inventory:create',
      'reports:view'
    ]
  }
};

const ALL_PERMISSIONS = [
  { group: '资产管理', items: [
    { key: 'assets:view', label: '查看资产' },
    { key: 'assets:create', label: '新增资产' },
    { key: 'assets:update', label: '修改资产' },
    { key: 'assets:delete', label: '删除资产' },
    { key: 'assets:import', label: '导入资产' },
    { key: 'assets:export', label: '导出资产' },
    { key: 'assets:batch', label: '批量操作' }
  ]},
  { group: '基础数据', items: [
    { key: 'categories:view', label: '查看类别' },
    { key: 'categories:manage', label: '管理类别' },
    { key: 'departments:view', label: '查看部门' },
    { key: 'departments:manage', label: '管理部门' },
    { key: 'suppliers:view', label: '查看供应商' },
    { key: 'suppliers:manage', label: '管理供应商' },
    { key: 'locations:view', label: '查看地点' },
    { key: 'locations:manage', label: '管理地点' }
  ]},
  { group: '业务操作', items: [
    { key: 'transfers:view', label: '查看调拨' },
    { key: 'transfers:create', label: '创建调拨' },
    { key: 'repairs:view', label: '查看维修' },
    { key: 'repairs:create', label: '创建维修' },
    { key: 'repairs:update', label: '更新维修' },
    { key: 'scraps:view', label: '查看报废' },
    { key: 'scraps:create', label: '创建报废' },
    { key: 'inventory:create', label: '创建盘点' },
    { key: 'inventory:execute', label: '执行盘点' },
    { key: 'inventory:complete', label: '完成盘点' }
  ]},
  { group: '报表与系统', items: [
    { key: 'reports:view', label: '查看报表' },
    { key: 'reports:export', label: '导出报表' },
    { key: 'users:view', label: '查看用户' },
    { key: 'users:manage', label: '管理用户' },
    { key: 'settings:view', label: '查看设置' },
    { key: 'settings:manage', label: '管理设置' },
    { key: 'logs:view', label: '查看日志' },
    { key: 'monitoring:view', label: '查看监控' }
  ]}
];

const hasPermission = (userRole, userPermissions, required) => {
  if (userRole === 'admin') return true;
  const perms = userPermissions || [];
  return perms.includes('*') || perms.includes(required);
};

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
  const cfg = db.prepare("SELECT value FROM system_configs WHERE [key] = 'role_permissions'").get();
  let roles;
  try { roles = cfg ? JSON.parse(cfg.value) : {}; } catch { roles = {}; }
  const merged = { ...DEFAULT_ROLES, ...roles };
  const role = merged[user.role];
  if (!role) {
    return res.json({ role: user.role, role_name: user.role, permissions: [] });
  }
  res.json({ role: user.role, role_name: role.name, permissions: role.permissions || [] });
});

router.post('/check', auth, (req, res) => {
  const { permission } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  if (user.role === 'admin') return res.json({ allowed: true });
  const cfg = db.prepare("SELECT value FROM system_configs WHERE [key] = 'role_permissions'").get();
  let roles;
  try { roles = cfg ? JSON.parse(cfg.value) : {}; } catch { roles = {}; }
  const merged = { ...DEFAULT_ROLES, ...roles };
  const role = merged[user.role];
  const perms = role?.permissions || [];
  res.json({ allowed: hasPermission(user.role, perms, permission) });
});

export { hasPermission };
export default router;
