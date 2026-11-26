import db from './db.js';
import { getCurrentDb } from './dbManager.js';
import { getConfig } from './configCenter.js';

// 超级管理员角色键来自运行配置（默认 admin），不再写死；始终拥有全部权限
const superRole = () => getConfig('security.superRole') || 'admin';

// 统一权限模型：默认角色权限 + 系统可覆盖的自定义角色
export const DEFAULT_ROLES = {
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

export const ALL_PERMISSIONS = [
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

// 解析某角色实际拥有的权限数组（超级管理员直接返回 ['*']，角色键可配置）
export function resolvePermissions(role) {
  if (role === superRole()) return ['*'];
  const d = getCurrentDb() || db;
  let custom = {};
  try {
    const cfg = d.prepare("SELECT value FROM system_configs WHERE [key] = 'role_permissions'").get();
    if (cfg && cfg.value) custom = JSON.parse(cfg.value);
  } catch {}
  const merged = { ...DEFAULT_ROLES, ...custom };
  const r = merged[role];
  if (!r) return [];
  return r.permissions || [];
}

// 系统内置角色 + system_configs 中自定义角色的全部角色键
export function getAllRoleKeys() {
  const d = getCurrentDb() || db;
  let custom = {};
  try {
    const cfg = d.prepare("SELECT value FROM system_configs WHERE [key] = 'role_permissions'").get();
    if (cfg && cfg.value) custom = JSON.parse(cfg.value);
  } catch {}
  return Object.keys({ ...DEFAULT_ROLES, ...custom });
}

export function hasPermission(userRole, userPermissions, required) {
  if (userRole === superRole()) return true;
  const perms = userPermissions || [];
  return perms.includes('*') || perms.includes(required);
}
