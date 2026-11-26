// 运行时配置中心
// ---------------------------------------------------------------------------
// 目标：把原本散落在源码 / .env 中的硬编码配置集中为「可持久化、可在界面编辑、
// 可按规则校验」的运行时配置。所有配置项优先读取 system_configs 表中的值，
// 未配置时回退到 .env 环境变量，再回退到内置默认值。
//
// 设计约束：
// 1. 本模块不得 import dbManager.js（后者在加载期就会打开数据库），只通过
//    getCurrentDb() 的惰性注入访问数据库，避免循环依赖与启动顺序问题。
// 2. 部分配置（端口 / CORS / 限流 / JWT Secret / bcrypt 轮数）在进程启动时
//    被各模块读取一次，修改后需要重启才能生效；这些项在 DEFINITIONS 中标了
//    restart: true，界面会显示「重启后生效」提示。
// 3. JWT_SECRET 不允许通过界面读取明文（sensitive: true），仅可写入覆盖。
// ---------------------------------------------------------------------------
import { getCurrentDb, getCurrentType } from './dbManager.js';

/** 配置项定义：类型 / 默认值 / 环境变量回退 / 校验 / 是否需重启 / 是否敏感 */
export const DEFINITIONS = {
  // ---- 网络与部署 ----
  'server.port': {
    group: '网络与部署', label: '服务端口', type: 'number',
    default: 3000, env: 'PORT', min: 1, max: 65535, restart: true,
    hint: '后端监听端口，修改后需重启服务'
  },
  'server.trustProxy': {
    group: '网络与部署', label: '信任反向代理', type: 'boolean',
    default: false, env: 'TRUST_PROXY', restart: true,
    hint: '部署在 Nginx 等反代后开启，使限流按真实客户端 IP 生效'
  },
  'cors.origins': {
    group: '网络与部署', label: 'CORS 允许来源', type: 'string',
    default: '', env: 'CORS_ORIGINS', restart: true,
    hint: '逗号分隔的允许来源；留空表示使用内置默认白名单'
  },
  'api.rateLimit': {
    group: '网络与部署', label: 'API 限流（次/分钟）', type: 'number',
    default: 300, env: 'API_RATE_LIMIT', min: 1, max: 100000, restart: true,
    hint: '每 IP 每分钟允许的请求数'
  },

  // ---- 安全与鉴权 ----
  'security.jwtSecret': {
    group: '安全与鉴权', label: 'JWT 签名密钥', type: 'string',
    default: '', env: 'JWT_SECRET', sensitive: true, restart: true,
    minLength: 32,
    hint: '至少 32 字节强随机值；写入后不再回显，生产环境强烈建议设置'
  },
  'security.jwtAccessTtl': {
    group: '安全与鉴权', label: '访问令牌有效期', type: 'string',
    default: '15m', env: 'JWT_ACCESS_TTL', restart: true,
    pattern: '^\\d+\\s*[smhd]$',
    hint: '支持 s/m/h/d 单位，如 15m、2h'
  },
  'security.jwtRefreshTtl': {
    group: '安全与鉴权', label: '刷新令牌有效期', type: 'string',
    default: '7d', env: 'JWT_REFRESH_TTL', restart: true,
    pattern: '^\\d+\\s*[smhd]$',
    hint: '支持 s/m/h/d 单位，如 7d'
  },
  'security.jwtIssuer': {
    group: '安全与鉴权', label: 'JWT 签发者', type: 'string',
    default: 'device-asset-system', env: 'JWT_ISSUER', restart: true
  },
  'security.jwtAudience': {
    group: '安全与鉴权', label: 'JWT 受众', type: 'string',
    default: 'device-asset-system-client', env: 'JWT_AUDIENCE', restart: true
  },
  'security.bcryptRounds': {
    group: '安全与鉴权', label: '密码加密轮数', type: 'number',
    default: 12, env: 'BCRYPT_ROUNDS', min: 4, max: 16, restart: true,
    hint: 'bcrypt 计算轮数，越高越安全但登录越慢（4-16）'
  },
  'security.passwordMinLength': {
    group: '安全与鉴权', label: '密码最小长度', type: 'number',
    default: 8, min: 6, max: 64, restart: false,
    hint: '所有经接口设置/修改的密码必须满足此长度'
  },
  'security.passwordRequireAlnum': {
    group: '安全与鉴权', label: '密码须含字母和数字', type: 'boolean',
    default: true, restart: false
  },
  'security.loginFailLimit': {
    group: '安全与鉴权', label: '账号锁定失败次数', type: 'number',
    default: 5, min: 3, max: 50, restart: true,
    hint: '同一账号连续失败达到该次数后临时锁定'
  },
  'security.loginLockMinutes': {
    group: '安全与鉴权', label: '账号锁定时长（分钟）', type: 'number',
    default: 10, min: 1, max: 1440, restart: true
  },
  'security.loginRateLimit': {
    group: '安全与鉴权', label: '登录接口限流（次/15分钟）', type: 'number',
    default: 20, min: 1, max: 1000, restart: true
  },
  'security.superRole': {
    group: '安全与鉴权', label: '超级管理员角色键', type: 'string',
    default: 'admin', restart: false,
    hint: '该角色始终拥有全部权限且不可删除，防止系统锁死。可改为其它角色键'
  },

  // ---- 备份策略 ----
  'backup.keep': {
    group: '备份策略', label: '备份保留份数', type: 'number',
    default: 14, env: 'BACKUP_KEEP', min: 1, max: 365, restart: true
  },
  'backup.hour': {
    group: '备份策略', label: '每日备份时间（小时）', type: 'number',
    default: 2, min: 0, max: 23, restart: true,
    hint: '每日 0-23 点整点窗口内执行自动备份'
  },

  // ---- 显示覆盖（不修改采集值，仅覆盖界面展示文本）----
  'display.version': {
    group: '显示覆盖', label: '系统版本显示值', type: 'string',
    default: '', restart: false,
    hint: '留空则显示 package.json 中的真实版本号'
  },
  'display.serverTimeFormat': {
    group: '显示覆盖', label: '服务器时间格式', type: 'string',
    default: 'zh-CN', restart: false,
    hint: '传给 toLocaleString 的区域标识，如 zh-CN / en-US'
  },
  'display.serverTimeOverride': {
    group: '显示覆盖', label: '服务器时间显示文本', type: 'string',
    default: '', restart: false,
    hint: '留空显示真实服务器时间；可填写固定文本覆盖展示（如统一时区说明）'
  },
  'display.dbTypeLabel': {
    group: '显示覆盖', label: '数据库类型显示名', type: 'string',
    default: '', restart: false,
    hint: '留空则显示真实数据库类型（SQLite/MySQL/SQL Server/Access）'
  }
};

/** 需要隐藏回显的键 */
const SENSITIVE_KEYS = Object.keys(DEFINITIONS).filter((k) => DEFINITIONS[k].sensitive);

const configCache = new Map();
let cacheReady = false;

function db() {
  try {
    return getCurrentDb() || null;
  } catch {
    return null;
  }
}

function readAllFromDb() {
  const d = db();
  if (!d) return {};
  try {
    const rows = d.prepare('SELECT [key], value FROM system_configs').all();
    const out = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  } catch {
    return {};
  }
}

/** 刷新内存缓存（数据库结构未就绪时安全返回） */
export function reloadConfig() {
  const rows = readAllFromDb();
  configCache.clear();
  for (const [k, v] of Object.entries(rows)) {
    if (k.startsWith('runtime.')) configCache.set(k.slice('runtime.'.length), v);
  }
  cacheReady = true;
  return configCache.size;
}

function ensureCache() {
  if (!cacheReady) reloadConfig();
}

/** 取原始字符串值：数据库 > .env > 默认值 */
export function getRaw(key) {
  const def = DEFINITIONS[key];
  if (!def) return undefined;
  ensureCache();
  if (configCache.has(key)) return configCache.get(key);
  if (def.env && process.env[def.env] !== undefined && process.env[def.env] !== '') {
    return process.env[def.env];
  }
  return def.default === undefined ? '' : String(def.default);
}

/** 按定义类型转换后的值 */
export function getConfig(key) {
  const def = DEFINITIONS[key];
  if (!def) return undefined;
  const raw = getRaw(key);
  switch (def.type) {
    case 'number': {
      const n = Number(raw);
      return Number.isFinite(n) ? n : def.default;
    }
    case 'boolean':
      return raw === true || raw === 'true' || raw === '1' || raw === 1;
    default:
      return raw === undefined || raw === null ? '' : String(raw);
  }
}

/** 首次启动时把 .env / 默认值写入数据库，使后续全部配置以数据库为准 */
export function seedConfigs() {
  const d = db();
  if (!d) return { seeded: 0, skipped: true };
  reloadConfig();
  let seeded = 0;
  const type = getCurrentType();
  let sql;
  if (type === 'mysql') {
    sql = d.prepare('INSERT IGNORE INTO system_configs (`key`, value) VALUES (?, ?)');
  } else if (type === 'mssql') {
    sql = d.prepare('IF NOT EXISTS (SELECT 1 FROM system_configs WHERE [key]=?) INSERT INTO system_configs ([key], value) VALUES (?, ?)');
  } else {
    sql = d.prepare('INSERT OR IGNORE INTO system_configs (key, value) VALUES (?, ?)');
  }
  for (const key of Object.keys(DEFINITIONS)) {
    if (configCache.has(key)) continue;
    const val = getRaw(key);
    try {
      // JWT_SECRET 若未配置，不落库（让 auth.js 保持自动生成临时密钥的既有行为）
      if (key === 'security.jwtSecret' && !val) continue;
      if (type === 'mssql') sql.run('runtime.' + key, 'runtime.' + key, String(val));
      else sql.run('runtime.' + key, String(val));
      seeded++;
    } catch {}
  }
  reloadConfig();
  return { seeded, skipped: false };
}

/** 校验单个值，返回错误文案或 null */
export function validateConfigValue(key, value) {
  const def = DEFINITIONS[key];
  if (!def) return `未知配置项: ${key}`;
  let v = value;
  if (def.type === 'boolean') {
    if (typeof v === 'string') {
      if (v !== 'true' && v !== 'false' && v !== '1' && v !== '0') return `${def.label} 必须为布尔值`;
      v = v === 'true' || v === '1';
    }
    if (typeof v !== 'boolean') return `${def.label} 必须为布尔值`;
    return null;
  }
  if (def.type === 'number') {
    const n = Number(v);
    if (!Number.isFinite(n)) return `${def.label} 必须为数字`;
    if (def.min !== undefined && n < def.min) return `${def.label} 不能小于 ${def.min}`;
    if (def.max !== undefined && n > def.max) return `${def.label} 不能大于 ${def.max}`;
    if (!Number.isInteger(n)) return `${def.label} 必须为整数`;
    return null;
  }
  v = v === undefined || v === null ? '' : String(v);
  if (def.minLength && v.length < def.minLength) return `${def.label} 长度不能少于 ${def.minLength}`;
  if (def.pattern && !new RegExp(def.pattern).test(v.trim())) return `${def.label} 格式不正确`;
  return null;
}

/** 批量写入配置；返回需要重启的键与跳过的键 */
export function setConfigs(values) {
  const d = db();
  if (!d) throw new Error('数据库未就绪，无法保存配置');
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('配置内容必须为对象');
  }
  const errors = [];
  const normalized = {};
  for (const [key, value] of Object.entries(values)) {
    if (!DEFINITIONS[key]) {
      errors.push(`未知配置项: ${key}`);
      continue;
    }
    const err = validateConfigValue(key, value);
    if (err) {
      errors.push(err);
      continue;
    }
    let v = value;
    if (DEFINITIONS[key].type === 'boolean') {
      v = v === true || v === 'true' || v === '1';
    }
    normalized[key] = String(v);
  }
  if (errors.length) {
    const e = new Error(errors.join('；'));
    e.validationErrors = errors;
    throw e;
  }

  const type = getCurrentType();
  let sql;
  if (type === 'mysql') {
    sql = d.prepare('INSERT INTO system_configs (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value=VALUES(value)');
  } else if (type === 'mssql') {
    sql = d.prepare("IF NOT EXISTS (SELECT 1 FROM system_configs WHERE [key]=?) INSERT INTO system_configs ([key], value) VALUES (?, ?); ELSE UPDATE system_configs SET value=? WHERE [key]=?");
  } else {
    sql = d.prepare('INSERT INTO system_configs (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  }
  for (const [key, value] of Object.entries(normalized)) {
    if (type === 'mssql') sql.run('runtime.' + key, 'runtime.' + key, value, value, 'runtime.' + key);
    else sql.run('runtime.' + key, value);
  }
  reloadConfig();

  const restartKeys = Object.keys(normalized).filter((k) => DEFINITIONS[k].restart);
  return { updated: Object.keys(normalized), restartRequired: restartKeys };
}

/** 重置为 .env / 默认值（删除数据库覆盖记录） */
export function resetConfigs(keys) {
  const d = db();
  if (!d) throw new Error('数据库未就绪，无法重置配置');
  const list = Array.isArray(keys) && keys.length ? keys : Object.keys(DEFINITIONS);
  for (const key of list) {
    if (!DEFINITIONS[key]) continue;
    try {
      const type = getCurrentType();
      if (type === 'mssql') d.prepare('DELETE FROM system_configs WHERE [key]=?').run('runtime.' + key);
      else d.prepare('DELETE FROM system_configs WHERE key=?').run('runtime.' + key);
    } catch {}
  }
  reloadConfig();
  return { reset: list.filter((k) => DEFINITIONS[k]) };
}

/** 供界面展示：分组 + 当前值（敏感值不回显） */
export function listConfigs() {
  ensureCache();
  const groups = {};
  for (const [key, def] of Object.entries(DEFINITIONS)) {
    if (!groups[def.group]) groups[def.group] = [];
    const source = configCache.has(key) ? 'database' : (def.env && process.env[def.env] ? 'env' : 'default');
    groups[def.group].push({
      key,
      label: def.label,
      type: def.type,
      value: def.sensitive ? '' : getConfig(key),
      masked: !!def.sensitive && configCache.has(key),
      source,
      restart: !!def.restart,
      hint: def.hint || '',
      min: def.min,
      max: def.max,
      minLength: def.minLength
    });
  }
  return {
    groups: Object.entries(groups).map(([name, items]) => ({ name, items })),
    currentType: getCurrentType()
  };
}

/** 判断某项是否被数据库覆盖（用于审计与重置按钮状态） */
export function isOverridden(key) {
  ensureCache();
  return configCache.has(key);
}

export { SENSITIVE_KEYS };
