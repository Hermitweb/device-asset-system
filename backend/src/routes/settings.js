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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
  for (const t of tables) {
    try {
      counts[t] = d.prepare(`SELECT COUNT(*) as c FROM ${t}`).get()?.c || 0;
    } catch { counts[t] = 0; }
  }
  try { counts.in_use = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'in_use'").get()?.c || 0; } catch { counts.in_use = 0; }
  try { counts.idle = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'idle'").get()?.c || 0; } catch { counts.idle = 0; }
  try { counts.repair = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'repair'").get()?.c || 0; } catch { counts.repair = 0; }
  try { counts.scrapped = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status = 'scrapped'").get()?.c || 0; } catch { counts.scrapped = 0; }

  const cfg = {};
  try {
    d.prepare('SELECT key, value FROM system_configs').all().forEach(r => { cfg[r.key] = r.value; });
  } catch {}

  const dbTypeLabel = type === 'mysql' ? 'MySQL' : type === 'mssql' ? 'SQL Server' : type === 'access' ? 'Access' : 'SQLite';

  res.json({
    version: cfg.system_version || 'v1.0.0',
    system_name: cfg.system_name || '设备资产管理系统',
    database: dbTypeLabel,
    db_type: type,
    db_journal_mode: type === 'access' ? 'N/A (readonly)' : 'N/A',
    db_integrity: 'ok',
    server_time: new Date().toLocaleString('zh-CN', { hour12: false }),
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
  });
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
    system_version: config.system_version || 'v1.0.0',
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
    system_version: cfg.system_version || 'v1.0.0',
    warnings_enabled: cfg.warnings_enabled !== 'false' && cfg.warnings_enabled !== '0'
  });
});

router.get('/db-info', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可查看数据库信息' });
  res.json(getDatabaseInfo());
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

router.post('/db-config/apply', auth, ah(async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可修改数据库配置' });
  const cfg = req.body;
  if (!cfg || !cfg.type) return res.status(400).json({ error: '请指定数据库类型' });
  if (cfg.type !== 'sqlite') {
    return res.status(400).json({ error: `当前版本仅完整支持 SQLite 数据库，暂不支持切换到 ${cfg.type}` });
  }
  try {
    // 切换/重设数据库前先做一次即时备份（当前仅 SQLite 可通过），保证可回退
    if (getCurrentType() === 'sqlite') {
      try {
        await backupNow();
      } catch (be) {
        return res.status(500).json({ error: '切换前自动备份失败，已中止切换: ' + be.message });
      }
    }
    await applyConfig(cfg);
    const type = getCurrentType();
    const label = type === 'mysql' ? 'MySQL' : type === 'mssql' ? 'SQL Server' : 'SQLite';
    res.json({ success: true, message: `已切换到 ${label} 数据库` });
  } catch (e) {
    res.status(400).json({ error: e.message });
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
  if (type !== 'sqlite') {
    // 明确拒绝而非假成功：外部数据库请使用对应工具（MySQL: mysqldump / SQL Server: BACKUP DATABASE）
    return res.status(400).json({ error: `当前数据库类型为 ${type}，本接口仅支持 SQLite 在线备份，请使用对应数据库工具执行备份` });
  }
  try {
    const file = await backupNow();
    res.json({ success: true, message: '备份完成', file: path.basename(file) });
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
