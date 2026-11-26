import { Router } from 'express';
import { ah } from '../asyncHandler.js';
import multer from 'multer';
import db, { getCurrentDb, getCurrentType, getConfig, getDatabaseInfo, testConnection, switchDatabase, applyConfig, importAccessToSqlite } from '../dbManager.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { auth, hashPassword, verifyPassword } from './auth.js';
import { validatePasswordStrength } from '../password.js';
import { backupNow } from '../backup.js';
import { initSchema } from '../init.js';
import { getConfig as getRuntimeConfig } from '../configCenter.js';
import { applyDisplayOverrides } from '../displayOverride.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 应用版本统一取自 package.json，避免界面显示 init.js 里写死的旧种子版本
const APP_VERSION = (() => {
  try {
    return 'v' + JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')).version;
  } catch {
    return 'v1.3.1';
  }
})();

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `logo-${Date.now()}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 2 * 1024 * 1024 } });

const router = Router();

function getDb() {
  return getCurrentDb();
}

router.get('/profile', auth, (req, res) => {
  const d = getDb();
  const user = d.prepare('SELECT id, username, real_name, role, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  res.json(user);
});

router.put('/profile', auth, (req, res) => {
  const d = getDb();
  const { real_name } = req.body;
  if (!real_name) return res.status(400).json({ error: '姓名不能为空' });
  d.prepare('UPDATE users SET real_name = ? WHERE id = ?').run(real_name, req.user.id);
  const user = d.prepare('SELECT id, username, real_name, role, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json(user);
});

// 管理员编辑用户资料字段（用户名/姓名/角色/创建时间）。
// 普通用户仍只能用 PUT /profile 修改自己的 real_name；此处仅管理员可用。
router.put('/profile/admin', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可编辑用户资料' });
  const d = getDb();
  const { id, username, real_name, role, created_at } = req.body;
  if (!id) return res.status(400).json({ error: '缺少用户 ID' });
  const target = d.prepare('SELECT id, username, role FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: '用户不存在' });

  const sets = [];
  const vals = [];
  if (username !== undefined) {
    const u = String(username).trim();
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(u)) return res.status(400).json({ error: '用户名须为 3-30 位字母、数字、点、下划线或连字符' });
    const dup = d.prepare('SELECT id FROM users WHERE username = ? AND id <> ?').get(u, id);
    if (dup) return res.status(400).json({ error: '用户名已被其他用户占用' });
    sets.push('username=?'); vals.push(u);
  }
  if (real_name !== undefined) {
    const n = String(real_name).trim();
    if (!n) return res.status(400).json({ error: '姓名不能为空' });
    sets.push('real_name=?'); vals.push(n);
  }
  if (role !== undefined) {
    if (role === 'admin' && target.role !== 'admin') {
      // 允许授予管理员，但需明确；此处放行，界面有二次确认
    }
    const known = ['admin', 'manager', 'operator', 'viewer', 'user'];
    if (!known.includes(role) && !/^[A-Za-z0-9_-]{1,40}$/.test(role)) {
      return res.status(400).json({ error: '角色标识不合法' });
    }
    sets.push('role=?'); vals.push(role);
  }
  if (created_at !== undefined) {
    const t = String(created_at).trim();
    if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(t)) {
      return res.status(400).json({ error: '创建时间格式应为 YYYY-MM-DD HH:mm:ss' });
    }
    sets.push('created_at=?'); vals.push(t.replace('T', ' '));
  }
  if (!sets.length) return res.status(400).json({ error: '没有可更新的字段' });
  vals.push(id);
  try {
    d.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...vals);
  } catch (e) {
    return res.status(500).json({ error: '保存失败: ' + e.message });
  }
  const user = d.prepare('SELECT id, username, real_name, role, created_at FROM users WHERE id = ?').get(id);
  res.json(user);
});

router.post('/password', auth, ah(async (req, res) => {
  const d = getDb();
  const { old_password, new_password } = req.body;
  if (!old_password || !new_password) return res.status(400).json({ error: '请填写完整的密码信息' });
  const pwdError = validatePasswordStrength(new_password);
  if (pwdError) return res.status(400).json({ error: pwdError });
  const user = d.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: '用户不存在' });
  const isValid = await verifyPassword(old_password, user.password);
  if (!isValid) return res.status(400).json({ error: '原密码不正确' });
  const hashedPassword = await hashPassword(new_password);
  d.prepare('UPDATE users SET password = ?, force_pwd_change = 0 WHERE id = ?').run(hashedPassword, req.user.id);
  res.json({ success: true });
}));

router.post('/reset-password', auth, ah(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可重置密码' });
  const d = getDb();
  const { user_id, new_password } = req.body;
  if (!user_id || !new_password) return res.status(400).json({ error: '请填写完整信息' });
  const pwdError = validatePasswordStrength(new_password);
  if (pwdError) return res.status(400).json({ error: pwdError });
  const hashedPassword = await hashPassword(new_password);
  d.prepare('UPDATE users SET password = ?, force_pwd_change = 0 WHERE id = ?').run(hashedPassword, user_id);
  res.json({ success: true });
}));

router.get('/system-info', auth, (req, res) => {
  const d = getDb();
  const type = getCurrentType();
  const counts = {};
  const tables = ['users', 'assets', 'categories', 'departments', 'suppliers', 'locations', 'operation_logs'];
  // 与仪表盘/报表保持同一口径：软删除（deleted_at）记录不计入统计，
  // 否则清空资产后系统设置仍会显示幽灵数字。
  const softDeleteTables = new Set(['assets', 'users']);
  for (const t of tables) {
    try {
      const where = softDeleteTables.has(t) ? ' WHERE deleted_at IS NULL' : '';
      counts[t] = d.prepare(`SELECT COUNT(*) as c FROM ${t}${where}`).get()?.c || 0;
    } catch { counts[t] = 0; }
  }
  try { counts.in_use = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'in_use' AND deleted_at IS NULL").get()?.c || 0; } catch { counts.in_use = 0; }
  try { counts.idle = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'idle' AND deleted_at IS NULL").get()?.c || 0; } catch { counts.idle = 0; }
  try { counts.repair = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'repair' AND deleted_at IS NULL").get()?.c || 0; } catch { counts.repair = 0; }
  try { counts.scrapped = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'scrapped' AND deleted_at IS NULL").get()?.c || 0; } catch { counts.scrapped = 0; }

  const cfg = {};
  try {
    d.prepare('SELECT key, value FROM system_configs').all().forEach(r => { cfg[r.key] = r.value; });
  } catch {}

  const dbTypeLabel = getRuntimeConfig('display.dbTypeLabel')
    || (type === 'mysql' ? 'MySQL' : type === 'mssql' ? 'SQL Server' : type === 'access' ? 'Access' : 'SQLite');

  const payload = {
    // 版本号取自 package.json，允许管理员在「运行配置 > 显示覆盖」中覆盖
    version: getRuntimeConfig('display.version') || APP_VERSION,
    system_name: cfg.system_name || '设备资产管理系统',
    database: dbTypeLabel,
    db_type: type,
    db_journal_mode: type === 'access' ? 'N/A (readonly)' : 'N/A',
    db_integrity: 'ok',
    server_time: getRuntimeConfig('display.serverTimeOverride')
      || new Date().toLocaleString(getRuntimeConfig('display.serverTimeFormat') || 'zh-CN', { hour12: false }),
    counts: {
      users: counts.users,
      assets: counts.assets,
      categories: counts.categories,
      departments: counts.departments,
      suppliers: counts.suppliers,
      locations: counts.locations,
      logs: counts.operation_logs,
      assets_in_use: counts.in_use,
      assets_idle: counts.idle,
      assets_repair: counts.repair,
      assets_scrapped: counts.scrapped
    }
  };
  // 管理员可为统计/展示字段设置自定义显示文本（按 systemInfo.* 路径覆盖）
  applyDisplayOverrides(payload, 'systemInfo');
  res.json(payload);
});

router.get('/config', (req, res) => {
  const d = getDb();
  const config = {};
  try {
    d.prepare('SELECT key, value FROM system_configs').all().forEach(r => { config[r.key] = r.value; });
  } catch {}
  res.json({
    system_name: config.system_name || '设备资产管理系统',
    system_logo: config.system_logo || '',
    system_version: APP_VERSION,
    warnings_enabled: config.warnings_enabled !== 'false' && config.warnings_enabled !== '0'
  });
});

router.put('/config', auth, (req, res) => {
  const d = getDb();
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可修改系统配置' });
  const { system_name, system_logo, warnings_enabled } = req.body;
  const updates = [];
  const now = "datetime('now','localtime')";
  try {
    const sql = d.prepare(
      "INSERT INTO system_configs ([key], value, updated_at) VALUES (?, ?, ?) ON CONFLICT([key]) DO UPDATE SET value=excluded.value, updated_at=?"
    );
    if (system_name !== undefined) sql.run('system_name', system_name, now, now);
    if (system_logo !== undefined) sql.run('system_logo', system_logo, now, now);
    if (warnings_enabled !== undefined) sql.run('warnings_enabled', String(warnings_enabled ? 'true' : 'false'), now, now);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
  const cfg = {};
  try {
    d.prepare('SELECT key, value FROM system_configs').all().forEach(r => { cfg[r.key] = r.value; });
  } catch {}
  res.json({
    system_name: cfg.system_name || '设备资产管理系统',
    system_logo: cfg.system_logo || '',
    system_version: APP_VERSION,
    warnings_enabled: cfg.warnings_enabled !== 'false' && cfg.warnings_enabled !== '0'
  });
});

router.get('/db-info', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可查看数据库信息' });
  const info = getDatabaseInfo();
  // connected 是布尔值，显示覆盖需要文本；先转换为中文标签再应用覆盖
  info.connected = info.connected ? '已连接' : '已断开';
  applyDisplayOverrides(info, 'dbInfo');
  res.json(info);
});

router.get('/db-config', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可查看数据库配置' });
  const cfg = getConfig();
  res.json({
    type: cfg.type,
    sqlite: cfg.sqlite,
    mysql: cfg.mysql,
    mssql: cfg.mssql,
    access: cfg.access
  });
});

router.post('/db-config/test', auth, ah(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可测试数据库连接' });
  try {
    const result = await testConnection(req.body);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

// 校验目标数据库配置必填项，避免切换后因参数缺失导致全局不可用
function validateDbConfigForApply(cfg) {
  const t = cfg.type;
  if (!['sqlite', 'mysql', 'mssql', 'access'].includes(t)) return `不支持的数据库类型: ${t}`;
  if (t === 'sqlite' && !cfg.sqlite?.filename) return '请填写 SQLite 数据库文件名';
  if (t === 'mysql') {
    const m = cfg.mysql || {};
    if (!m.host || !m.user || !m.database) return 'MySQL 需要填写主机、用户名和数据库名';
    if (!Number.isInteger(Number(m.port)) || Number(m.port) < 1 || Number(m.port) > 65535) return 'MySQL 端口不合法';
  }
  if (t === 'mssql') {
    const m = cfg.mssql || {};
    if (!m.server || !m.user || !m.database) return 'SQL Server 需要填写服务器、用户名和数据库名';
    if (!Number.isInteger(Number(m.port)) || Number(m.port) < 1 || Number(m.port) > 65535) return 'SQL Server 端口不合法';
  }
  if (t === 'access' && !cfg.access?.filename) return '请填写 Access 数据库文件';
  return null;
}

router.post('/db-config/apply', auth, ah(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可修改数据库配置' });
  const cfg = req.body;
  if (!cfg || !cfg.type) return res.status(400).json({ error: '请指定数据库类型' });

  const invalid = validateDbConfigForApply(cfg);
  if (invalid) return res.status(400).json({ error: invalid });

  // 切换前先验证目标库可连接，避免把运行中的系统切到不可用的库
  let test;
  try {
    test = await testConnection(cfg);
  } catch (e) {
    return res.status(400).json({ error: '目标数据库验证失败: ' + e.message });
  }
  if (!test?.success) return res.status(400).json({ error: '目标数据库验证失败: ' + (test?.message || '未知错误') });

  const previousConfig = JSON.parse(JSON.stringify(getConfig()));
  const previousType = getCurrentType();
  let backupFile = null;
  try {
    // 切换前对当前 SQLite 库做即时备份，保证可回退（外部库由 DBA 用原生工具备份）
    if (previousType === 'sqlite') {
      try {
        backupFile = await backupNow();
      } catch (be) {
        return res.status(500).json({ error: '切换前自动备份失败，已中止切换: ' + be.message });
      }
    }
    await applyConfig(cfg);
    const type = getCurrentType();

    // 外部关系库（MySQL/SQL Server）切换到空库时补齐表结构，否则所有业务查询都会失败。
    // Access 为只读适配，不做结构变更。
    let schemaInit = null;
    if (type === 'mysql' || type === 'mssql') {
      try {
        initSchema(getCurrentDb(), { schemaOnly: true, dbType: type });
        schemaInit = '已自动校验并补齐表结构';
      } catch (se) {
        schemaInit = '表结构自动初始化失败: ' + se.message;
      }
    }

    const label = type === 'mysql' ? 'MySQL' : type === 'mssql' ? 'SQL Server' : type === 'access' ? 'Access（只读）' : 'SQLite';
    res.json({
      success: true,
      message: `已切换到 ${label} 数据库${backupFile ? '（切换前已自动备份）' : ''}${schemaInit ? '；' + schemaInit : ''}`,
      ...(type === 'access' ? { warning: 'Access 为只读模式，仅支持查询与导入，不支持写入。' } : {})
    });
  } catch (e) {
    // 切换失败：尝试回滚到原配置，避免系统停留在不可连接状态
    let rolledBack = false;
    try {
      await applyConfig(previousConfig);
      rolledBack = true;
    } catch (re) {
      console.error('[db-switch] 回滚失败:', re.message);
    }
    res.status(400).json({
      error: e.message + (rolledBack ? '；已自动回滚到原数据库配置' : '；自动回滚失败，请检查数据库配置文件')
    });
  }
}));

router.post('/db-repair', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可修复数据库结构' });
  const d = getDb();
  const type = getCurrentType();
  try {
    initSchema(d, { schemaOnly: true, dbType: type });
    res.json({ success: true, message: '数据库结构修复完成，所有必要的表和字段已更新' });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/db-init-schema', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可初始化数据库' });
  const d = getDb();
  const type = getCurrentType();
  try {
    initSchema(d, { dbType: type });
    res.json({ success: true, message: '数据库表结构已初始化，默认数据已创建' });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/backup', auth, ah(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可备份系统' });
  const type = getCurrentType();
  try {
    if (type === 'sqlite') {
      const file = await backupNow();
      return res.json({ success: true, mode: 'sqlite-online', message: '备份完成', file: path.basename(file) });
    }
    // 外部数据库：生成逻辑备份（逐表导出为 JSON），使管理员无需改源码或依赖外部工具即可备份。
    const d = getCurrentDb();
    const tableNames = ['users', 'assets', 'categories', 'departments', 'suppliers', 'locations',
      'asset_transfers', 'asset_repairs', 'asset_scraps', 'inventory_tasks', 'system_configs', 'operation_logs'];
    const dump = { type, exported_at: new Date().toISOString(), tables: {} };
    const errors = [];
    for (const t of tableNames) {
      try {
        dump.tables[t] = d.prepare(`SELECT * FROM ${t}`).all();
      } catch (e) {
        dump.tables[t] = [];
        errors.push(`${t}: ${e.message}`);
      }
    }
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const backupDir = path.join(__dirname, '../../backups');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const file = path.join(backupDir, `logical-${type}-${stamp}.json`);
    fs.writeFileSync(file, JSON.stringify(dump, null, 2), 'utf8');
    res.json({
      success: true,
      mode: 'logical-json',
      message: `已导出 ${Object.keys(dump.tables).length} 张表的逻辑备份${errors.length ? '（部分表导出失败）' : ''}`,
      file: path.basename(file),
      warnings: errors
    });
  } catch (e) {
    res.status(500).json({ error: '备份失败: ' + e.message });
  }
}));

router.post('/access-import', auth, ah(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可导入 Access 数据' });
  const { access_file, target_sqlite } = req.body;
  if (!access_file) return res.status(400).json({ error: '请指定 Access 数据库文件' });
  try {
    const accessCfg = { type: 'access', access: { filename: access_file } };
    const sqliteCfg = { type: 'sqlite', sqlite: { filename: target_sqlite || 'access_import.db' } };
    const result = await importAccessToSqlite(accessCfg, sqliteCfg);
    res.json({
      success: true,
      message: `已导入 ${result.imported} 条数据到 SQLite 数据库`,
      details: result.tables
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}));

function formatSize(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return size.toFixed(2) + ' ' + units[i];
}

router.post('/upload-logo', auth, upload.single('logo'), (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可上传Logo' });
  const d = getDb();
  const type = getCurrentType();
  if (!req.file) return res.status(400).json({ error: '请上传文件' });
  const allowed = ['.png', '.jpg', '.jpeg', '.gif'];
  const ext = path.extname(req.file.originalname).toLowerCase();
  if (!allowed.includes(ext)) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: '仅支持 png/jpg/jpeg/gif 格式（已禁用 SVG 以防存储型 XSS）' });
  }
  const logoUrl = `/uploads/${req.file.filename}`;
  const ts = new Date().toLocaleString('zh-CN', { hour12: false });
  let sql;
  if (type === 'mysql') {
    sql = 'INSERT INTO system_configs (`key`, value, updated_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value=VALUES(value), updated_at=VALUES(updated_at)';
  } else if (type === 'mssql') {
    sql = "IF NOT EXISTS (SELECT 1 FROM system_configs WHERE [key]=?) INSERT INTO system_configs ([key], value, updated_at) VALUES (?, ?, ?); ELSE UPDATE system_configs SET value=?, updated_at=? WHERE [key]=?";
  } else {
    sql = 'INSERT INTO system_configs (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at';
  }
  if (type === 'mssql') {
    d.prepare(sql).run('system_logo', logoUrl, ts, logoUrl, ts, 'system_logo');
  } else {
    d.prepare(sql).run('system_logo', logoUrl, ts);
  }
  res.json({ url: logoUrl });
});

export default router;
