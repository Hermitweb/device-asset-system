import { test } from 'node:test';
import assert from 'node:assert/strict';
import translateSqliteSql from '../src/sqlDialect.js';

test('sqlite/access 目标原样透传', () => {
  const r = translateSqliteSql("UPDATE t SET a=datetime('now','localtime') WHERE id=?", 'sqlite');
  assert.equal(r.sql, "UPDATE t SET a=datetime('now','localtime') WHERE id=?");
  assert.equal(r.swapLimitParams, false);
});

test('MySQL：datetime 函数翻译为 NOW()', () => {
  const r = translateSqliteSql("UPDATE assets SET updated_at=datetime('now','localtime') WHERE id=?", 'mysql');
  assert.ok(r.sql.includes('NOW()'));
  assert.ok(!r.sql.includes('datetime('));
});

test('MSSQL：datetime 函数翻译为 GETDATE()', () => {
  const r = translateSqliteSql("INSERT INTO t (a) VALUES (datetime('now'))", 'mssql');
  assert.ok(r.sql.includes('GETDATE()'));
});

test('MySQL：INSERT OR IGNORE 翻译为 INSERT IGNORE', () => {
  const r = translateSqliteSql('INSERT OR IGNORE INTO assets (code) VALUES (?)', 'mysql');
  assert.ok(r.sql.includes('INSERT IGNORE INTO'));
});

test('MSSQL：INSERT OR IGNORE 明确报错（冲突跳过语义不可译）', () => {
  assert.throws(() => translateSqliteSql('INSERT OR IGNORE INTO t (a) VALUES (1)', 'mssql'), /INSERT OR IGNORE/);
});

test('MySQL：ON CONFLICT DO UPDATE 翻译为 ON DUPLICATE KEY UPDATE + VALUES()', () => {
  const r = translateSqliteSql(
    'INSERT INTO configs (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',
    'mysql'
  );
  assert.ok(r.sql.includes('ON DUPLICATE KEY UPDATE'));
  assert.ok(r.sql.includes('v = VALUES(v)'));
  assert.ok(!r.sql.includes('excluded.'));
});

test('MSSQL：ON CONFLICT DO UPDATE 明确报错', () => {
  assert.throws(
    () => translateSqliteSql('INSERT INTO t (a) VALUES (1) ON CONFLICT(a) DO UPDATE SET a=excluded.a', 'mssql'),
    /ON CONFLICT/
  );
});

test('MSSQL：LIMIT ? OFFSET ? 翻译为 OFFSET/FETCH 且标记参数翻转', () => {
  const r = translateSqliteSql('SELECT * FROM t WHERE a=? ORDER BY id LIMIT ? OFFSET ?', 'mssql');
  assert.ok(r.sql.includes('FETCH NEXT'));
  assert.ok(r.sql.includes('OFFSET '));
  assert.equal(r.swapLimitParams, true);
  assert.ok(r.sql.includes('@p0'));
  assert.ok(!r.sql.includes('?'));
});

test('MSSQL：缺 ORDER BY 时自动补恒定排序键', () => {
  const r = translateSqliteSql('SELECT * FROM t LIMIT 10', 'mssql');
  assert.ok(r.sql.includes('ORDER BY (SELECT NULL)'));
  assert.ok(r.sql.includes('FETCH NEXT 10 ROWS ONLY'));
});
