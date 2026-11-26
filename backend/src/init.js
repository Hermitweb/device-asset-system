import bcrypt from 'bcryptjs';
import { getConfig } from './configCenter.js';

// 种子管理员密码的加密轮数取自运行配置（首次启动回退到环境变量/默认值 12）
const BCRYPT_ROUNDS = getConfig('security.bcryptRounds');

export function getSchemaSQL(type = 'sqlite') {
  if (type === 'sqlite') {
    return [
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        real_name TEXT,
        role TEXT NOT NULL DEFAULT 'user',
        department_id INTEGER,
        phone TEXT,
        force_pwd_change INTEGER DEFAULT 0,
        deleted_at TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS departments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        parent_id INTEGER,
        manager TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code TEXT UNIQUE,
        depreciation_rate REAL DEFAULT 0,
        useful_life INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS suppliers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        contact TEXT,
        phone TEXT,
        address TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS locations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_code TEXT UNIQUE NOT NULL,
        card_code TEXT,
        name TEXT NOT NULL,
        specification TEXT,
        category_id INTEGER,
        department_id INTEGER,
        user_id INTEGER,
        user_name TEXT,
        supplier_id INTEGER,
        location_id INTEGER,
        purchase_date TEXT,
        book_date TEXT,
        status TEXT DEFAULT 'in_use',
        unit TEXT,
        book_quantity INTEGER DEFAULT 1,
        actual_quantity INTEGER DEFAULT 1,
        remark TEXT,
        photo TEXT,
        deleted_at TEXT,
        original_value REAL DEFAULT 0,
        net_value REAL DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now','localtime')),
        updated_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS asset_transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id INTEGER,
        from_department_id INTEGER,
        to_department_id INTEGER,
        from_user_id INTEGER,
        to_user_id INTEGER,
        reason TEXT,
        status TEXT DEFAULT 'pending',
        applicant TEXT,
        approver TEXT,
        applied_at TEXT DEFAULT (datetime('now','localtime')),
        approved_at TEXT,
        completed_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS asset_repairs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id INTEGER,
        description TEXT,
        status TEXT DEFAULT 'pending',
        applicant TEXT,
        handler TEXT,
        repair_cost REAL DEFAULT 0,
        repair_date TEXT,
        remark TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime')),
        completed_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS asset_scraps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        asset_id INTEGER,
        reason TEXT,
        status TEXT DEFAULT 'pending',
        applicant TEXT,
        approver TEXT,
        applied_at TEXT DEFAULT (datetime('now','localtime')),
        approved_at TEXT,
        completed_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS inventory_tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        scope TEXT,
        status TEXT DEFAULT 'pending',
        creator TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime')),
        completed_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS inventory_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER,
        asset_id INTEGER,
        system_quantity INTEGER,
        actual_quantity INTEGER,
        result TEXT DEFAULT 'pending',
        operator TEXT,
        operated_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS operation_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        action TEXT,
        target TEXT,
        detail TEXT,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS system_configs (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT,
        related_id INTEGER,
        is_read INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS asset_tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        created_at TEXT DEFAULT (datetime('now','localtime'))
      )`,
      `CREATE TABLE IF NOT EXISTS token_blacklist (
        jti TEXT PRIMARY KEY,
        exp INTEGER
      )`,
      // 常用筛选/分组索引（随 initSchema 幂等创建；initSchema 的表完整性校验不受影响）
      `CREATE INDEX IF NOT EXISTS idx_assets_category ON assets(category_id)`,
      `CREATE INDEX IF NOT EXISTS idx_assets_department ON assets(department_id)`,
      `CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status)`,
      `CREATE INDEX IF NOT EXISTS idx_assets_deleted ON assets(deleted_at)`,
      `CREATE INDEX IF NOT EXISTS idx_logs_created ON operation_logs(created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_logs_action ON operation_logs(action)`
    ];
  }

  if (type === 'mysql') {
    return [
      `CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        real_name VARCHAR(100),
        role VARCHAR(20) NOT NULL DEFAULT 'user',
        department_id INT,
        phone VARCHAR(50),
        force_pwd_change INT DEFAULT 0,
        deleted_at VARCHAR(30) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS departments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) UNIQUE NOT NULL,
        parent_id INT,
        manager VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        code VARCHAR(50) UNIQUE,
        depreciation_rate FLOAT DEFAULT 0,
        useful_life INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS suppliers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        contact VARCHAR(100),
        phone VARCHAR(50),
        address TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS locations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS assets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        asset_code VARCHAR(100) UNIQUE NOT NULL,
        card_code VARCHAR(50),
        name VARCHAR(200) NOT NULL,
        specification VARCHAR(255),
        category_id INT,
        department_id INT,
        user_id INT,
        user_name VARCHAR(100),
        supplier_id INT,
        location_id INT,
        purchase_date VARCHAR(20),
        book_date VARCHAR(20),
        status VARCHAR(30) DEFAULT 'in_use',
        unit VARCHAR(20),
        book_quantity INT DEFAULT 1,
        actual_quantity INT DEFAULT 1,
        remark TEXT,
        photo VARCHAR(500),
        deleted_at VARCHAR(30) NULL,
        original_value FLOAT DEFAULT 0,
        net_value FLOAT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS asset_transfers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        asset_id INT,
        from_department_id INT,
        to_department_id INT,
        from_user_id INT,
        to_user_id INT,
        reason TEXT,
        status VARCHAR(30) DEFAULT 'pending',
        applicant VARCHAR(100),
        approver VARCHAR(100),
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        approved_at TIMESTAMP NULL,
        completed_at TIMESTAMP NULL
      )`,
      `CREATE TABLE IF NOT EXISTS asset_repairs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        asset_id INT,
        description TEXT,
        status VARCHAR(30) DEFAULT 'pending',
        applicant VARCHAR(100),
        handler VARCHAR(100),
        repair_cost FLOAT DEFAULT 0,
        repair_date VARCHAR(20),
        remark TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        completed_at TIMESTAMP NULL
      )`,
      `CREATE TABLE IF NOT EXISTS asset_scraps (
        id INT AUTO_INCREMENT PRIMARY KEY,
        asset_id INT,
        reason TEXT,
        status VARCHAR(30) DEFAULT 'pending',
        applicant VARCHAR(100),
        approver VARCHAR(100),
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        approved_at TIMESTAMP NULL,
        completed_at TIMESTAMP NULL
      )`,
      `CREATE TABLE IF NOT EXISTS inventory_tasks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        scope VARCHAR(100),
        status VARCHAR(30) DEFAULT 'pending',
        creator VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        completed_at TIMESTAMP NULL
      )`,
      `CREATE TABLE IF NOT EXISTS inventory_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        task_id INT,
        asset_id INT,
        system_quantity INT,
        actual_quantity INT,
        result VARCHAR(30) DEFAULT 'pending',
        operator VARCHAR(100),
        operated_at TIMESTAMP NULL
      )`,
      `CREATE TABLE IF NOT EXISTS operation_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT,
        action VARCHAR(50),
        target VARCHAR(200),
        detail TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS system_configs (
        \`key\` VARCHAR(100) PRIMARY KEY,
        value TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS token_blacklist (
        jti VARCHAR(128) PRIMARY KEY,
        exp INT
      )`
    ];
  }

  if (type === 'mssql') {
    return [
      `CREATE TABLE IF NOT EXISTS users (
        id INT IDENTITY(1,1) PRIMARY KEY,
        username NVARCHAR(100) UNIQUE NOT NULL,
        password NVARCHAR(255) NOT NULL,
        real_name NVARCHAR(100),
        role NVARCHAR(20) NOT NULL DEFAULT 'user',
        department_id INT,
        phone NVARCHAR(50),
        force_pwd_change INT DEFAULT 0,
        deleted_at VARCHAR(30) NULL,
        created_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS departments (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name NVARCHAR(100) UNIQUE NOT NULL,
        parent_id INT,
        manager NVARCHAR(100),
        created_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS categories (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name NVARCHAR(100) NOT NULL,
        code NVARCHAR(50) UNIQUE,
        depreciation_rate FLOAT DEFAULT 0,
        useful_life INT DEFAULT 0,
        created_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS suppliers (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name NVARCHAR(100) NOT NULL,
        contact NVARCHAR(100),
        phone NVARCHAR(50),
        address NVARCHAR(MAX),
        created_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS locations (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name NVARCHAR(100) NOT NULL,
        description NVARCHAR(MAX),
        created_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS assets (
        id INT IDENTITY(1,1) PRIMARY KEY,
        asset_code NVARCHAR(100) UNIQUE NOT NULL,
        card_code NVARCHAR(50),
        name NVARCHAR(200) NOT NULL,
        specification NVARCHAR(255),
        category_id INT,
        department_id INT,
        user_id INT,
        user_name NVARCHAR(100),
        supplier_id INT,
        location_id INT,
        purchase_date NVARCHAR(20),
        book_date NVARCHAR(20),
        status NVARCHAR(30) DEFAULT 'in_use',
        unit NVARCHAR(20),
        book_quantity INT DEFAULT 1,
        actual_quantity INT DEFAULT 1,
        remark NVARCHAR(MAX),
        photo NVARCHAR(500),
        deleted_at VARCHAR(30) NULL,
        original_value FLOAT DEFAULT 0,
        net_value FLOAT DEFAULT 0,
        created_at DATETIME DEFAULT GETDATE(),
        updated_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS asset_transfers (
        id INT IDENTITY(1,1) PRIMARY KEY,
        asset_id INT,
        from_department_id INT,
        to_department_id INT,
        from_user_id INT,
        to_user_id INT,
        reason NVARCHAR(MAX),
        status NVARCHAR(30) DEFAULT 'pending',
        applicant NVARCHAR(100),
        approver NVARCHAR(100),
        applied_at DATETIME DEFAULT GETDATE(),
        approved_at DATETIME,
        completed_at DATETIME
      )`,
      `CREATE TABLE IF NOT EXISTS asset_repairs (
        id INT IDENTITY(1,1) PRIMARY KEY,
        asset_id INT,
        description NVARCHAR(MAX),
        status NVARCHAR(30) DEFAULT 'pending',
        applicant NVARCHAR(100),
        handler NVARCHAR(100),
        repair_cost FLOAT DEFAULT 0,
        repair_date NVARCHAR(20),
        remark NVARCHAR(MAX),
        created_at DATETIME DEFAULT GETDATE(),
        completed_at DATETIME
      )`,
      `CREATE TABLE IF NOT EXISTS asset_scraps (
        id INT IDENTITY(1,1) PRIMARY KEY,
        asset_id INT,
        reason NVARCHAR(MAX),
        status NVARCHAR(30) DEFAULT 'pending',
        applicant NVARCHAR(100),
        approver NVARCHAR(100),
        applied_at DATETIME DEFAULT GETDATE(),
        approved_at DATETIME,
        completed_at DATETIME
      )`,
      `CREATE TABLE IF NOT EXISTS inventory_tasks (
        id INT IDENTITY(1,1) PRIMARY KEY,
        name NVARCHAR(200) NOT NULL,
        description NVARCHAR(MAX),
        scope NVARCHAR(100),
        status NVARCHAR(30) DEFAULT 'pending',
        creator NVARCHAR(100),
        created_at DATETIME DEFAULT GETDATE(),
        completed_at DATETIME
      )`,
      `CREATE TABLE IF NOT EXISTS inventory_items (
        id INT IDENTITY(1,1) PRIMARY KEY,
        task_id INT,
        asset_id INT,
        system_quantity INT,
        actual_quantity INT,
        result NVARCHAR(30) DEFAULT 'pending',
        operator NVARCHAR(100),
        operated_at DATETIME
      )`,
      `CREATE TABLE IF NOT EXISTS operation_logs (
        id INT IDENTITY(1,1) PRIMARY KEY,
        user_id INT,
        action NVARCHAR(50),
        target NVARCHAR(200),
        detail NVARCHAR(MAX),
        created_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS system_configs (
        [key] NVARCHAR(100) PRIMARY KEY,
        value NVARCHAR(MAX),
        updated_at DATETIME DEFAULT GETDATE()
      )`,
      `CREATE TABLE IF NOT EXISTS token_blacklist (
        jti NVARCHAR(128) PRIMARY KEY,
        exp BIGINT
      )`
    ];
  }

  return [];
}

export function initSchema(db, opts = {}) {
  const { schemaOnly = false, dbType = 'sqlite' } = opts;

  const schemaSQLs = getSchemaSQL(dbType);
  for (const sql of schemaSQLs) {
    try {
      db.exec(sql);
    } catch (e) {
      console.warn('Schema init warning:', e.message);
    }
  }

  // 快速失败校验：历史上建表失败被上面的 catch 静默跳过，曾导致核心表缺失（如 assets）、依赖它的接口全部 500。
  // 初始化完成后必须核对关键表齐全，缺失即中止启动。
  if (dbType === 'sqlite') {
    const expectedTables = ['users', 'departments', 'categories', 'suppliers', 'locations', 'assets',
      'asset_transfers', 'asset_repairs', 'asset_scraps', 'inventory_tasks', 'inventory_items',
      'operation_logs', 'system_configs', 'notifications', 'asset_tags', 'token_blacklist'];
    const existingTables = new Set(
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name)
    );
    const missingTables = expectedTables.filter((t) => !existingTables.has(t));
    if (missingTables.length > 0) {
      throw new Error('Schema init incomplete, missing tables: ' + missingTables.join(', '));
    }
  }

  if (schemaOnly) {
    return;
  }

  const defaults = [
    ['system_name', '设备资产管理系统'],
    ['system_logo', ''],
    ['system_version', 'v1.3.1']
  ];
  const insertCfg = db.prepare(
    dbType === 'sqlite'
      ? 'INSERT OR IGNORE INTO system_configs (key, value) VALUES (?, ?)'
      : dbType === 'mysql'
        ? 'INSERT IGNORE INTO system_configs (`key`, value) VALUES (?, ?)'
        : "IF NOT EXISTS (SELECT 1 FROM system_configs WHERE [key] = ?) INSERT INTO system_configs ([key], value) VALUES (?, ?)"
  );
  for (const c of defaults) {
    try {
      insertCfg.run(...c);
    } catch (e) {}
  }

  // 兼容已存在但未含 force_pwd_change 列的旧库（SQLite 语法；MySQL/MSSQL 该列已在 DDL 中，ALTER 失败可忽略）
  try {
    db.exec('ALTER TABLE users ADD COLUMN force_pwd_change INTEGER DEFAULT 0');
  } catch (e) {}

  // P2-5 软删除：assets / users 增加 deleted_at 列（新库在 DDL 中，旧库 ALTER 兼容）
  try { db.exec('ALTER TABLE assets ADD COLUMN deleted_at TEXT'); } catch (e) {}
  try { db.exec('ALTER TABLE users ADD COLUMN deleted_at TEXT'); } catch (e) {}

  // P3-2 安全审计日志表：记录 401/403/登录失败/敏感操作
  db.exec(`CREATE TABLE IF NOT EXISTS security_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    user_id INTEGER,
    username TEXT,
    ip TEXT,
    path TEXT,
    method TEXT,
    detail TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);
  try { db.exec("CREATE INDEX IF NOT EXISTS idx_security_logs_type ON security_logs(event_type, created_at)"); } catch (e) {}

  // P0-2：默认管理员口令必须哈希存储，并标记强制改密
  const admin = db.prepare('SELECT * FROM users WHERE username = ?').get('admin');
  if (!admin) {
    const hashedAdminPwd = bcrypt.hashSync('admin123', BCRYPT_ROUNDS);
    db.prepare('INSERT INTO users (username, password, real_name, role, force_pwd_change) VALUES (?, ?, ?, ?, ?)')
      .run('admin', hashedAdminPwd, '系统管理员', 'admin', 1);
  }

  // 一次性迁移：将历史明文密码统一重新哈希为 bcrypt（彻底移除明文存储回退）
  try {
    const users = db.prepare('SELECT id, password FROM users').all();
    for (const u of users) {
      if (u.password && !u.password.startsWith('$2') && !u.password.startsWith('$bcrypt')) {
        const hashed = bcrypt.hashSync(u.password, BCRYPT_ROUNDS);
        db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashed, u.id);
      }
    }
  } catch (e) {
    console.warn('[init] 密码迁移跳过:', e.message);
  }

  // 若默认管理员仍在使用初始口令 admin123，标记强制改密（覆盖已存在的旧库）
  try {
    const defAdmin = db.prepare("SELECT id, password FROM users WHERE username = 'admin'").get();
    if (defAdmin && bcrypt.compareSync('admin123', defAdmin.password)) {
      db.prepare('UPDATE users SET force_pwd_change = 1 WHERE id = ?').run(defAdmin.id);
    }
  } catch (e) {}

  const dept = db.prepare('SELECT * FROM departments WHERE name = ?').get('人力资源部');
  if (!dept) {
    const insertDept = db.prepare('INSERT INTO departments (name) VALUES (?)');
    const depts = ['人力资源部', '行政部', '财务部', '市场部', '研发部', '销售部', '生产部'];
    for (const d of depts) {
      try { insertDept.run(d); } catch {}
    }
  }

  const catCount = db.prepare('SELECT COUNT(*) as c FROM categories').get()?.c || 0;
  if (catCount === 0) {
    const insertCat = db.prepare('INSERT INTO categories (name, code) VALUES (?, ?)');
    const cats = [
      ['机器设备', 'JQ'],
      ['电子设备', 'DZ'],
      ['其他设备', 'QT'],
      ['办公家具', 'BJ'],
      ['运输工具', 'YS'],
      ['低值易耗', 'DZ1']
    ];
    for (const c of cats) {
      try { insertCat.run(...c); } catch {}
    }
  }

  const locCount = db.prepare('SELECT COUNT(*) as c FROM locations').get()?.c || 0;
  if (locCount === 0) {
    const insertLoc = db.prepare('INSERT INTO locations (name) VALUES (?)');
    const locs = ['1楼展厅', '办公楼大门', '1楼-3楼茶水间', '2号办公楼', '2号宿舍楼', '3号宿舍楼', '仓库', '研发区'];
    for (const l of locs) {
      try { insertLoc.run(l); } catch {}
    }
  }
}
