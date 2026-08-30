import Database from 'better-sqlite3';
import mysql from 'mysql2/promise';
import mssql from 'mssql';
import MDBReader from 'mdb-reader';
import { translateSqliteSql } from './sqlDialect.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '../data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const CONFIG_FILE = path.join(DATA_DIR, 'db_config.json');

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      if (!cfg.access) {
        cfg.access = { filename: '', password: '' };
      }
      return cfg;
    }
  } catch {}
  return {
    type: 'sqlite',
    sqlite: { filename: 'asset.db' },
    mysql: { host: 'localhost', port: 3306, user: 'root', password: '', database: 'asset_system' },
    mssql: { server: 'localhost', port: 1433, user: 'sa', password: '', database: 'asset_system', options: { encrypt: false } },
    access: { filename: '', password: '' }
  };
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

let config = loadConfig();
let currentDb = null;
let currentType = null;
let currentAccessReader = null;
let currentAccessPath = null;

async function mysqlQuery(pool, sql, params) {
  const [result] = await pool.execute(sql, params || []);
  // 写语句（INSERT/UPDATE/DELETE）返回统一 shape；SELECT 返回行数组
  if (Array.isArray(result)) return result;
  return {
    changes: result.affectedRows ?? 0,
    lastInsertRowid: result.insertId ?? undefined,
    warningStatus: result.warningStatus
  };
}

async function mssqlQuery(pool, sql, params) {
  // MSSQL 不支持 ? 占位符，替换为 @pN；并处理 LIMIT 翻译
  const t = translateSqliteSql(sql, 'mssql');
  const finalParams = t.swapLimitParams ? [...(params || [])].reverse() : (params || []);
  let execSql = t.sql;
  // 再次兜底替换 ?（translate 已处理，但保险起见）
  let pi = 0;
  execSql = execSql.replace(/\?/g, () => `@p${pi++}`);
  const request = pool.request();
  finalParams.forEach((v, i) => request.input(`p${i}`, v));
  const isInsert = /^\s*INSERT\s+(OR\s+IGNORE\s+)?INTO/i.test(execSql);
  const result = await request.query(execSql);
  if (isInsert) {
    const idResult = await pool.request().query('SELECT SCOPE_IDENTITY() AS insert_id');
    const insertId = idResult.recordset?.[0]?.insert_id;
    return {
      changes: result.rowsAffected?.[0] ?? 0,
      lastInsertRowid: insertId != null && insertId !== '' ? Number(insertId) : undefined
    };
  }
  if (result.recordset) return result.recordset;
  return { changes: result.rowsAffected?.[0] ?? 0 };
}

class AccessQueryAdapter {
  constructor(reader, filePath) {
    this.reader = reader;
    this.filePath = filePath;
    this._tableCache = {};
  }

  _getTableData(tableName) {
    if (!this._tableCache[tableName]) {
      this._tableCache[tableName] = this.reader.getTable(tableName).getData();
    }
    return this._tableCache[tableName];
  }

  _parseWhere(sql) {
    const whereMatch = sql.match(/WHERE\s+(.+?)(?:ORDER BY|LIMIT|GROUP BY|$)/i);
    if (!whereMatch) return null;
    const whereClause = whereMatch[1].trim();
    return whereClause;
  }

  _filterData(data, whereClause) {
    if (!whereClause) return data;
    return data.filter(row => {
      const conditions = whereClause.split('AND').map(c => c.trim());
      return conditions.every(cond => {
        const match = cond.match(/(\w+)\s*(=|<>|!=|>|<|>=|<=|LIKE)\s*'?([^'"\s]+)'?/i);
        if (!match) return true;
        const [, field, op, value] = match;
        const rowVal = row[field];
        switch (op.toUpperCase()) {
          case '=': return String(rowVal) === value;
          case '<>': case '!=': return String(rowVal) !== value;
          case '>': return Number(rowVal) > Number(value);
          case '<': return Number(rowVal) < Number(value);
          case '>=': return Number(rowVal) >= Number(value);
          case '<=': return Number(rowVal) <= Number(value);
          case 'LIKE': return String(rowVal).includes(value.replace(/%/g, ''));
          default: return true;
        }
      });
    });
  }

  _getLimitOffset(sql) {
    const limitMatch = sql.match(/LIMIT\s+(\d+)(?:\s+OFFSET\s+(\d+))?/i);
    if (limitMatch) {
      return { limit: parseInt(limitMatch[1]), offset: parseInt(limitMatch[2] || '0') };
    }
    return { limit: null, offset: 0 };
  }

  query(sql, params = []) {
    const upperSql = sql.toUpperCase().trim();

    if (upperSql.startsWith('SELECT COUNT') || upperSql.startsWith('SELECT MAX') || upperSql.startsWith('SELECT SUM') || upperSql.startsWith('SELECT AVG')) {
      const tableMatch = sql.match(/FROM\s+(\w+)/i);
      if (!tableMatch) throw new Error('无法解析 SQL 语句');
      const tableName = tableMatch[1];
      const data = this._getTableData(tableName);
      const whereClause = this._parseWhere(sql);
      const filtered = this._filterData(data, whereClause);

      if (upperSql.includes('COUNT')) return [{ count: filtered.length }];
      if (upperSql.includes('MAX')) {
        const colMatch = sql.match(/SELECT\s+MAX\(\s*(\w+)\s*\)/i);
        if (colMatch) {
          const values = filtered.map(r => Number(r[colMatch[1]])).filter(v => !isNaN(v));
          return values.length ? [{ max: Math.max(...values) }] : [{ max: 0 }];
        }
      }
      if (upperSql.includes('SUM')) {
        const colMatch = sql.match(/SELECT\s+SUM\(\s*(\w+)\s*\)/i);
        if (colMatch) {
          const sum = filtered.reduce((acc, r) => acc + Number(r[colMatch[1]] || 0), 0);
          return [{ sum }];
        }
      }
      if (upperSql.includes('AVG')) {
        const colMatch = sql.match(/SELECT\s+AVG\(\s*(\w+)\s*\)/i);
        if (colMatch && filtered.length) {
          const sum = filtered.reduce((acc, r) => acc + Number(r[colMatch[1]] || 0), 0);
          return [{ avg: sum / filtered.length }];
        }
        return [{ avg: 0 }];
      }
      return [{ count: 0 }];
    }

    if (upperSql.startsWith('SELECT')) {
      const tableMatch = sql.match(/FROM\s+(\w+)/i);
      if (!tableMatch) throw new Error('无法解析 SQL 语句');
      const tableName = tableMatch[1];
      const data = this._getTableData(tableName);
      const whereClause = this._parseWhere(sql);
      const filtered = this._filterData(data, whereClause);
      const { limit, offset } = this._getLimitOffset(sql);
      const result = filtered.slice(offset);
      return limit ? result.slice(0, limit) : result;
    }

    if (upperSql.startsWith('INSERT') || upperSql.startsWith('UPDATE') || upperSql.startsWith('DELETE')) {
      throw new Error('Access 数据库为只读模式，请使用 SQLite 进行写操作');
    }

    if (upperSql.startsWith('CREATE') || upperSql.startsWith('DROP') || upperSql.startsWith('ALTER')) {
      throw new Error('Access 数据库不支持结构变更');
    }

    return [];
  }

  listTables() {
    return this.reader.getTableNames({ normalTables: true });
  }

  getTableColumns(tableName) {
    return this.reader.getTable(tableName).getColumns();
  }

  getTableCount(tableName) {
    return this.reader.getTable(tableName).rowCount;
  }

  getDbInfo() {
    return {
      filename: path.basename(this.filePath),
      tables: this.listTables(),
      createdDate: this.reader.getCreationDate(),
      size: fs.existsSync(this.filePath) ? fs.statSync(this.filePath).size : 0
    };
  }

  close() {
    this._tableCache = {};
  }
}

class SyncPreparedStatement {
  constructor(adapter, sql, type) {
    this.adapter = adapter;
    this.sql = sql;
    this.type = type;
  }

  get(...params) {
    const rows = this.all(...params);
    return rows ? rows[0] : undefined;
  }

  all(...params) {
    if (this.type === 'sqlite') {
      return this.adapter.prepare(this.sql).all(...params);
    }
    if (this.type === 'mysql') {
      const t = translateSqliteSql(this.sql, 'mysql');
      const finalParams = t.swapLimitParams ? [...params].reverse() : params;
      return mysqlQuery(this.adapter, t.sql, finalParams);
    }
    if (this.type === 'mssql') {
      return mssqlQuery(this.adapter, this.sql, params);
    }
    if (this.type === 'access') {
      return this.adapter.query(this.sql, params);
    }
  }

  run(...params) {
    if (this.type === 'sqlite') {
      return this.adapter.prepare(this.sql).run(...params);
    }
    if (this.type === 'mysql') {
      const t = translateSqliteSql(this.sql, 'mysql');
      const finalParams = t.swapLimitParams ? [...params].reverse() : params;
      return mysqlQuery(this.adapter, t.sql, finalParams);
    }
    if (this.type === 'mssql') {
      return mssqlQuery(this.adapter, this.sql, params);
    }
    if (this.type === 'access') {
      throw new Error('Access 数据库为只读模式，不支持写入操作');
    }
  }
}

class SyncDatabaseAdapter {
  constructor(adapter, type) {
    this.adapter = adapter;
    this.type = type;
  }

  prepare(sql) {
    return new SyncPreparedStatement(this.adapter, sql, this.type);
  }

  exec(sql) {
    if (this.type === 'sqlite') {
      this.adapter.exec(sql);
      return;
    }
    if (this.type === 'access') {
      throw new Error('Access 数据库为只读模式，不支持 exec 操作');
    }
    const statements = sql.split(';').filter(s => s.trim());
    if (this.type === 'mysql') {
      for (const stmt of statements) {
        if (stmt.trim()) mysqlQuery(this.adapter, stmt, []);
      }
    } else if (this.type === 'mssql') {
      for (const stmt of statements) {
        if (stmt.trim()) mssqlQuery(this.adapter, stmt, []);
      }
    }
  }

  pragma(key) {
    if (this.type === 'sqlite') {
      return this.adapter.pragma(key);
    }
    return [{ [key]: this.type === 'access' ? 'readonly' : 'unknown' }];
  }

  transaction(fn) {
    return (...args) => {
      return fn(...args);
    };
  }

  close() {
    if (this.type === 'sqlite') {
      this.adapter.close();
    } else if (this.type === 'access') {
      this.adapter.close();
    }
  }
}

async function openDatabase(cfg) {
  if (currentDb) {
    try { currentDb.close(); } catch {}
    currentDb = null;
    currentType = null;
    currentAccessReader = null;
    currentAccessPath = null;
  }

  const type = cfg.type;

  if (type === 'sqlite') {
    const filename = cfg.sqlite?.filename || 'asset.db';
    const dbPath = path.join(DATA_DIR, filename);
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const raw = new Database(dbPath);
    raw.pragma('journal_mode = WAL');
    raw.pragma('foreign_keys = ON');
    currentDb = new SyncDatabaseAdapter(raw, 'sqlite');
    currentType = 'sqlite';
  } else if (type === 'mysql') {
    const pool = mysql.createPool({
      host: cfg.mysql.host,
      port: cfg.mysql.port,
      user: cfg.mysql.user,
      password: cfg.mysql.password,
      database: cfg.mysql.database,
      waitForConnections: true,
      connectionLimit: 5
    });
    await pool.getConnection();
    currentDb = new SyncDatabaseAdapter(pool, 'mysql');
    currentType = 'mysql';
  } else if (type === 'mssql') {
    const pool = await mssql.connect({
      server: cfg.mssql.server,
      port: cfg.mssql.port,
      user: cfg.mssql.user,
      password: cfg.mssql.password,
      database: cfg.mssql.database,
      options: cfg.mssql.options || { encrypt: false }
    });
    currentDb = new SyncDatabaseAdapter(pool, 'mssql');
    currentType = 'mssql';
  } else if (type === 'access') {
    const filename = cfg.access?.filename;
    if (!filename) throw new Error('请指定 Access 数据库文件名');
    let dbPath;
    if (path.isAbsolute(filename)) {
      dbPath = filename;
    } else {
      dbPath = path.join(DATA_DIR, filename);
    }
    if (!fs.existsSync(dbPath)) throw new Error('Access 数据库文件不存在');
    const buffer = fs.readFileSync(dbPath);
    const reader = new MDBReader(buffer, { password: cfg.access?.password || undefined });
    currentAccessReader = reader;
    currentAccessPath = dbPath;
    const adapter = new AccessQueryAdapter(reader, dbPath);
    currentDb = new SyncDatabaseAdapter(adapter, 'access');
    currentType = 'access';
  }

  config = cfg;
  saveConfig(config);
  return currentDb;
}

export function getCurrentDb() {
  return currentDb;
}

export function getCurrentType() {
  return currentType;
}

export function getConfig() {
  return config;
}

export function getCurrentAccessReader() {
  return currentAccessReader;
}

export function getCurrentAccessPath() {
  return currentAccessPath;
}

export async function testConnection(cfg) {
  const type = cfg.type;
  try {
    if (type === 'sqlite') {
      const filename = cfg.sqlite?.filename || 'asset.db';
      const dbPath = path.join(DATA_DIR, filename);
      if (!fs.existsSync(dbPath)) {
        return { success: false, message: '数据库文件不存在' };
      }
      const db = new Database(dbPath);
      db.pragma('integrity_check');
      db.close();
      return { success: true, message: 'SQLite 数据库连接正常' };
    }
    if (type === 'mysql') {
      const pool = mysql.createPool({
        host: cfg.mysql.host,
        port: cfg.mysql.port,
        user: cfg.mysql.user,
        password: cfg.mysql.password,
        database: cfg.mysql.database,
        waitForConnections: true,
        connectionLimit: 1
      });
      await pool.getConnection();
      await pool.end();
      return { success: true, message: 'MySQL 数据库连接正常' };
    }
    if (type === 'mssql') {
      const pool = await mssql.connect({
        server: cfg.mssql.server,
        port: cfg.mssql.port,
        user: cfg.mssql.user,
        password: cfg.mssql.password,
        database: cfg.mssql.database,
        options: cfg.mssql.options || { encrypt: false }
      });
      pool.close();
      return { success: true, message: 'SQL Server 数据库连接正常' };
    }
    if (type === 'access') {
      const filename = cfg.access?.filename;
      if (!filename) return { success: false, message: '请指定 Access 数据库文件名' };
      let dbPath;
      if (path.isAbsolute(filename)) {
        dbPath = filename;
      } else {
        dbPath = path.join(DATA_DIR, filename);
      }
      if (!fs.existsSync(dbPath)) return { success: false, message: 'Access 数据库文件不存在' };
      const buffer = fs.readFileSync(dbPath);
      const reader = new MDBReader(buffer, { password: cfg.access?.password || undefined });
      const tables = reader.getTableNames({ normalTables: true });
      reader.getTableNames = reader.getTableNames.bind(reader);
      return {
        success: true,
        message: `Access 数据库连接正常（只读模式），共 ${tables.length} 个表`,
        tables: tables
      };
    }
    return { success: false, message: '未知数据库类型' };
  } catch (e) {
    return { success: false, message: e.message };
  }
}

export async function switchDatabase(cfg) {
  return openDatabase(cfg);
}

export async function applyConfig(newCfg) {
  return openDatabase(newCfg);
}

export async function importAccessToSqlite(accessCfg, sqliteCfg) {
  const filename = accessCfg.access?.filename;
  if (!filename) throw new Error('请指定 Access 数据库文件名');
  let accessPath;
  if (path.isAbsolute(filename)) {
    accessPath = filename;
  } else {
    accessPath = path.join(DATA_DIR, filename);
  }
  if (!fs.existsSync(accessPath)) throw new Error('Access 数据库文件不存在');

  const buffer = fs.readFileSync(accessPath);
  const reader = new MDBReader(buffer, { password: accessCfg.access?.password || undefined });

  const sqliteFile = sqliteCfg.sqlite?.filename || 'asset.db';
  const sqlitePath = path.join(DATA_DIR, sqliteFile);
  const sqliteDb = new Database(sqlitePath);

  const tables = reader.getTableNames({ normalTables: true });
  const results = { imported: 0, tables: [] };

  for (const tableName of tables) {
    try {
      const table = reader.getTable(tableName);
      const columns = table.getColumns();
      const data = table.getData();

      if (data.length === 0) {
        results.tables.push({ name: tableName, rows: 0, status: 'skipped (empty)' });
        continue;
      }

      const colDefs = columns.map(col => {
        let type = 'TEXT';
        if (col.type === 'integer' || col.type === 'byte' || col.type === 'long' || col.type === 'autoNumber') {
          type = 'INTEGER';
        } else if (col.type === 'double' || col.type === 'single' || col.type === 'currency') {
          type = 'REAL';
        } else if (col.type === 'boolean') {
          type = 'INTEGER';
        } else if (col.type === 'datetime' || col.type === 'datetimeextended') {
          type = 'TEXT';
        } else if (col.type === 'binary') {
          type = 'BLOB';
        }
        return `"${col.name}" ${type}`;
      }).join(', ');

      const createSql = `CREATE TABLE IF NOT EXISTS "${tableName}" (${colDefs})`;
      try {
        sqliteDb.exec(createSql);
      } catch {}

      const colNames = columns.map(c => `"${c.name}"`).join(', ');
      const placeholders = columns.map(() => '?').join(', ');
      const insertSql = `INSERT INTO "${tableName}" (${colNames}) VALUES (${placeholders})`;
      const insertStmt = sqliteDb.prepare(insertSql);

      let inserted = 0;
      for (const row of data) {
        const values = columns.map(col => {
          let val = row[col.name];
          if (val === null || val === undefined) return null;
          if (val instanceof Date) return val.toISOString().replace('T', ' ').substring(0, 19);
          if (typeof val === 'bigint') return Number(val);
          if (Buffer.isBuffer(val)) return val;
          return val;
        });
        try {
          insertStmt.run(...values);
          inserted++;
        } catch {}
      }

      results.imported += inserted;
      results.tables.push({ name: tableName, rows: inserted, status: 'imported' });
    } catch (e) {
      results.tables.push({ name: tableName, rows: 0, status: `error: ${e.message}` });
    }
  }

  sqliteDb.close();
  return results;
}

export function getDatabaseInfo() {
  const info = {
    type: currentType,
    connected: !!currentDb
  };

  if (!currentDb) return info;

  if (currentType === 'sqlite') {
    const filename = config.sqlite?.filename || 'asset.db';
    const dbPath = path.join(DATA_DIR, filename);
    const exists = fs.existsSync(dbPath);
    const stats = exists ? fs.statSync(dbPath) : null;
    try {
      const dbSize = currentDb.prepare("SELECT page_size * page_count as size FROM pragma_page_count(), pragma_page_size()").get()?.size || 0;
      info.database_filename = filename;
      info.database_path = dbPath;
      info.database_size = dbSize;
      info.database_size_display = formatSize(dbSize);
      info.integrity = currentDb.pragma('integrity_check')[0]?.integrity_check || 'unknown';
      info.journal_mode = currentDb.pragma('journal_mode')[0]?.journal_mode || 'unknown';
    } catch {}
    info.file_size = stats ? stats.size : 0;
    info.file_size_display = stats ? formatSize(stats.size) : '0 B';
  } else if (currentType === 'access') {
    info.database_filename = path.basename(currentAccessPath);
    info.database_path = currentAccessPath;
    const stats = fs.statSync(currentAccessPath);
    info.file_size = stats.size;
    info.file_size_display = formatSize(stats.size);
    info.database_size = stats.size;
    info.database_size_display = formatSize(stats.size);
    info.integrity = 'ok (readonly)';
    info.journal_mode = 'N/A';
  } else {
    info.database_filename = currentType === 'mysql' ? `${config.mysql.database}@${config.mysql.host}` : `${config.mssql.database}@${config.mssql.server}`;
    info.database_path = currentType === 'mysql'
      ? `mysql://${config.mysql.user}@${config.mysql.host}:${config.mysql.port}/${config.mysql.database}`
      : `sqlserver://${config.mssql.user}@${config.mssql.server}:${config.mssql.port}/${config.mssql.database}`;
    info.integrity = 'ok';
    info.journal_mode = 'N/A';
    info.database_size = 0;
    info.database_size_display = 'N/A';
    info.file_size = 0;
    info.file_size_display = 'N/A';
  }

  try {
    if (currentType === 'access') {
      const tables = currentAccessReader.getTableNames({ normalTables: true });
      info.tables = tables;
      info.tables_count = tables.length;
    } else {
      const tables = currentDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
      info.tables = tables.map(t => t.name);
      info.tables_count = tables.length;
    }
  } catch {
    info.tables = [];
    info.tables_count = 0;
  }

  info.server_time = new Date().toLocaleString('zh-CN', { hour12: false });
  return info;
}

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

const dbProxy = new Proxy({}, {
  get(target, prop) {
    if (!currentDb) throw new Error('数据库未连接');
    const value = currentDb[prop];
    if (typeof value === 'function') {
      return function (...args) {
        return value.apply(currentDb, args);
      };
    }
    return value;
  }
});

openDatabase(config).catch(e => console.error('Database connection failed:', e.message));

export default dbProxy;
