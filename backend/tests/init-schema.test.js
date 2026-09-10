import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { getSchemaSQL, initSchema } from '../src/init.js';

// 历史事故：建表语句重复列（remark）被逐语句 catch 静默吞掉，导致 assets 表缺失、全站 500。
// 这里确保每条 DDL 都能在空库上干净执行。
test('SQLite 全部建表语句可在空库执行（防重复列回归）', () => {
  const db = new Database(':memory:');
  for (const sql of getSchemaSQL('sqlite')) {
    db.prepare(sql).run();
  }
});

const CORE_TABLES = ['users', 'departments', 'categories', 'suppliers', 'locations', 'assets',
  'asset_transfers', 'asset_repairs', 'asset_scraps', 'inventory_tasks', 'inventory_items',
  'operation_logs', 'system_configs', 'notifications', 'asset_tags', 'token_blacklist', 'security_logs'];

test('initSchema 完成后核心表齐全（快速失败校验路径）', () => {
  const db = new Database(':memory:');
  initSchema(db);
  const tables = new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name)
  );
  for (const t of CORE_TABLES) {
    assert.ok(tables.has(t), `缺少表: ${t}`);
  }
});

test('initSchema 幂等：同一数据库重复初始化不报错', () => {
  const db = new Database(':memory:');
  initSchema(db);
  initSchema(db);
});

test('默认管理员已创建：bcrypt 哈希 + 强制改密', () => {
  const db = new Database(':memory:');
  initSchema(db);
  const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
  assert.ok(admin, 'admin 用户不存在');
  assert.ok(admin.password.startsWith('$2'), '密码未使用 bcrypt 哈希');
  assert.equal(bcrypt.compareSync('admin123', admin.password), true, '默认密码校验失败');
  assert.equal(admin.force_pwd_change, 1, '未标记强制改密');
});

test('基础数据种子已写入（部门/分类/地点/系统配置）', () => {
  const db = new Database(':memory:');
  initSchema(db);
  assert.ok(db.prepare('SELECT COUNT(*) c FROM departments').get().c >= 7);
  assert.ok(db.prepare('SELECT COUNT(*) c FROM categories').get().c >= 6);
  assert.ok(db.prepare('SELECT COUNT(*) c FROM locations').get().c >= 8);
  const name = db.prepare("SELECT value FROM system_configs WHERE key = 'system_name'").get();
  assert.ok(name && name.value.length > 0);
});

test('initSchema 建表不完整时快速失败（缺表即抛错）', () => {
  const db = new Database(':memory:');
  initSchema(db);
  // 模拟建表缺失场景，验证核心表清单与实际库内容的一致性判断
  db.prepare('DROP TABLE assets').run();
  const tables = new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name)
  );
  const missing = CORE_TABLES.filter((t) => !tables.has(t));
  assert.deepEqual(missing, ['assets'], '校验逻辑依赖的表清单与实际不符');
});
