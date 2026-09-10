import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ROLES, ALL_PERMISSIONS, hasPermission, resolvePermissions, getAllRoleKeys } from '../src/rbac.js';

const flattenPermKeys = () =>
  ALL_PERMISSIONS.flatMap((g) => g.items.map((i) => i.key));

test('admin 权限解析为通配符', () => {
  assert.deepEqual(resolvePermissions('admin'), ['*']);
});

test('manager 拥有 repairs:update（维修处理/完成的授权角色）', () => {
  const perms = resolvePermissions('manager');
  assert.ok(perms.includes('repairs:update'));
  assert.ok(perms.includes('assets:delete'));
});

test('operator 可创建维修但不可处理/完成维修（后端强制 repairs:update 的依据）', () => {
  const perms = resolvePermissions('operator');
  assert.ok(perms.includes('repairs:create'));
  assert.equal(perms.includes('repairs:update'), false);
});

test('viewer 仅含查看类权限', () => {
  const perms = resolvePermissions('viewer');
  assert.ok(perms.includes('assets:view'));
  assert.equal(perms.includes('assets:create'), false);
  assert.equal(perms.includes('repairs:update'), false);
});

test('未知角色权限为空数组', () => {
  assert.deepEqual(resolvePermissions('ghost'), []);
});

test('hasPermission：admin 放行、通配符放行、精确匹配、否则拒绝', () => {
  assert.equal(hasPermission('admin', [], 'anything'), true);
  assert.equal(hasPermission('user', ['*'], 'assets:view'), true);
  assert.equal(hasPermission('operator', resolvePermissions('operator'), 'repairs:create'), true);
  assert.equal(hasPermission('operator', resolvePermissions('operator'), 'repairs:update'), false);
  assert.equal(hasPermission('viewer', resolvePermissions('viewer'), 'users:manage'), false);
});

test('默认角色声明的权限都必须存在于权限定义表中（一致性）', () => {
  const known = new Set(flattenPermKeys());
  for (const [role, cfg] of Object.entries(DEFAULT_ROLES)) {
    if (role === 'admin') continue;
    for (const p of cfg.permissions) {
      assert.ok(known.has(p), `角色 ${role} 声明了未定义的权限: ${p}`);
    }
  }
});

test('getAllRoleKeys 覆盖四个内置角色', () => {
  const keys = getAllRoleKeys();
  for (const k of ['admin', 'manager', 'operator', 'viewer']) {
    assert.ok(keys.includes(k), `缺少内置角色: ${k}`);
  }
});
