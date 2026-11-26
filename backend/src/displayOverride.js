// 显示覆盖（Display Override）
// ---------------------------------------------------------------------------
// 控制面板中「系统信息 / 资产统计 / 数据统计 / 数据库连接信息 / 系统监控」等
// 区域的值来自真实采集或统计，属于只读数据，无法像业务字段那样直接修改。
// 为满足「部署后全部可在界面配置」的诉求，本模块提供统一的显示覆盖机制：
// 管理员可为任意目录字段设置自定义展示文本，后端在返回响应时按点分路径合并覆盖值。
//
// 真实采集/统计逻辑不受影响；覆盖仅作用于界面对外呈现，且留空即恢复真实值。
// ---------------------------------------------------------------------------
import { getCurrentDb, getCurrentType } from './dbManager.js';

const STORE_KEY = 'display.overrides';

/**
 * 可覆盖字段目录。path 为响应对象中的点分路径；group 用于界面分组；
 * label 为界面展示名。重置/清空通过从 map 中删除对应 key 实现。
 */
export const DISPLAY_FIELDS = [
  // 系统信息
  { path: 'systemInfo.system_name', group: '系统信息', label: '系统名称' },
  { path: 'systemInfo.version', group: '系统信息', label: '系统版本' },
  { path: 'systemInfo.database', group: '系统信息', label: '数据库' },
  { path: 'systemInfo.server_time', group: '系统信息', label: '服务器时间' },
  // 资产统计
  { path: 'systemInfo.counts.assets', group: '资产统计', label: '资产总数' },
  { path: 'systemInfo.counts.assets_in_use', group: '资产统计', label: '正常使用' },
  { path: 'systemInfo.counts.assets_idle', group: '资产统计', label: '闲置' },
  { path: 'systemInfo.counts.assets_repair', group: '资产统计', label: '维修中' },
  { path: 'systemInfo.counts.assets_scrapped', group: '资产统计', label: '已报废' },
  // 数据统计
  { path: 'systemInfo.counts.users', group: '数据统计', label: '用户数' },
  { path: 'systemInfo.counts.categories', group: '数据统计', label: '资产类别' },
  { path: 'systemInfo.counts.departments', group: '数据统计', label: '部门' },
  { path: 'systemInfo.counts.suppliers', group: '数据统计', label: '供应商' },
  { path: 'systemInfo.counts.locations', group: '数据统计', label: '存放地点' },
  { path: 'systemInfo.counts.logs', group: '数据统计', label: '操作日志' },
  // 数据库连接信息
  { path: 'dbInfo.type', group: '数据库连接信息', label: '数据库类型' },
  { path: 'dbInfo.connected', group: '数据库连接信息', label: '连接状态' },
  { path: 'dbInfo.database_path', group: '数据库连接信息', label: '连接地址' },
  { path: 'dbInfo.tables_count', group: '数据库连接信息', label: '数据表数' },
  { path: 'dbInfo.server_time', group: '数据库连接信息', label: '服务器时间' },
  // 系统监控 - 系统资源
  { path: 'monitoring.cpu.load_1min', group: '监控-系统资源', label: 'CPU 负载' },
  { path: 'monitoring.memory.usage_percent', group: '监控-系统资源', label: '内存使用' },
  { path: 'monitoring.uptime.system', group: '监控-系统资源', label: '系统运行' },
  { path: 'monitoring.uptime.process', group: '监控-系统资源', label: '进程运行' },
  { path: 'monitoring.hostname', group: '监控-系统资源', label: '主机名' },
  // 系统监控 - 数据库信息
  { path: 'monitoring.database.type', group: '监控-数据库', label: '数据库类型' },
  { path: 'monitoring.database.size', group: '监控-数据库', label: '数据库大小' },
  { path: 'monitoring.database.path', group: '监控-数据库', label: '数据库路径' },
  // 系统监控 - 系统配置
  { path: 'monitoringConfig.node_version', group: '监控-系统配置', label: 'Node 版本' },
  { path: 'monitoringConfig.environment', group: '监控-系统配置', label: '运行环境' },
  { path: 'monitoringConfig.port', group: '监控-系统配置', label: '端口' },
  { path: 'monitoringConfig.api_rate_limit', group: '监控-系统配置', label: 'API 限流' },
  { path: 'monitoringConfig.bcrypt_rounds', group: '监控-系统配置', label: '加密强度' }
];

const VALID_PATHS = new Set(DISPLAY_FIELDS.map((f) => f.path));

function db() {
  try { return getCurrentDb() || null; } catch { return null; }
}

/** 读取覆盖映射；任何异常都返回空映射，绝不影响主流程 */
export function getDisplayOverrides() {
  const d = db();
  if (!d) return {};
  try {
    const row = d.prepare('SELECT value FROM system_configs WHERE key = ?').get(STORE_KEY);
    if (!row || !row.value) return {};
    const parsed = JSON.parse(row.value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** 写入覆盖映射（整表替换） */
function writeDisplayOverrides(map) {
  const d = db();
  if (!d) throw new Error('数据库未就绪，无法保存显示覆盖');
  const value = JSON.stringify(map);
  const type = getCurrentType();
  if (type === 'mysql') {
    d.prepare('INSERT INTO system_configs (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value=VALUES(value)').run(STORE_KEY, value);
  } else if (type === 'mssql') {
    d.prepare('IF NOT EXISTS (SELECT 1 FROM system_configs WHERE [key]=?) INSERT INTO system_configs ([key], value) VALUES (?, ?); ELSE UPDATE system_configs SET value=? WHERE [key]=?')
      .run(STORE_KEY, STORE_KEY, value, value, STORE_KEY);
  } else {
    d.prepare('INSERT INTO system_configs (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(STORE_KEY, value);
  }
}

/** 校验并合并覆盖项。values: { path: text }，空文本表示清除该覆盖 */
export function setDisplayOverrides(values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('覆盖内容必须为对象');
  }
  const errors = [];
  const current = getDisplayOverrides();
  for (const [path, raw] of Object.entries(values)) {
    if (!VALID_PATHS.has(path)) {
      errors.push(`未知显示字段: ${path}`);
      continue;
    }
    const text = raw === null || raw === undefined ? '' : String(raw);
    if (text.length > 200) {
      errors.push(`「${path}」的显示文本不能超过 200 字`);
      continue;
    }
    if (text === '') delete current[path];
    else current[path] = text;
  }
  if (errors.length) {
    const e = new Error(errors.join('；'));
    e.validationErrors = errors;
    throw e;
  }
  writeDisplayOverrides(current);
  return { updated: Object.keys(values), total: Object.keys(current).length };
}

/** 重置（清除）指定路径的覆盖，不传则清除全部 */
export function resetDisplayOverrides(paths) {
  const current = getDisplayOverrides();
  const list = Array.isArray(paths) && paths.length ? paths : Object.keys(current);
  for (const p of list) delete current[p];
  writeDisplayOverrides(current);
  return { reset: list, total: Object.keys(current).length };
}

/**
 * 把覆盖值合并进响应对象。
 * @param {object} obj 响应对象
 * @param {string} root 根前缀，如 'systemInfo'、'dbInfo'、'monitoring'、'monitoringConfig'
 * @param {object} overrides 覆盖映射（可选，默认读取）
 */
export function applyDisplayOverrides(obj, root, overrides = null) {
  if (!obj || typeof obj !== 'object') return obj;
  const map = overrides || getDisplayOverrides();
  if (!Object.keys(map).length) return obj;
  for (const [path, text] of Object.entries(map)) {
    if (!path.startsWith(root + '.')) continue;
    const rel = path.slice(root.length + 1);
    const segments = rel.split('.');
    let target = obj;
    let ok = true;
    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i];
      if (target && typeof target === 'object' && seg in target) target = target[seg];
      else { ok = false; break; }
    }
    if (ok && target && typeof target === 'object') {
      target[segments[segments.length - 1]] = text;
    }
  }
  return obj;
}

/** 供界面展示的目录（按 group 聚合，附带当前覆盖值） */
export function listDisplayFields() {
  const overrides = getDisplayOverrides();
  const groups = {};
  for (const f of DISPLAY_FIELDS) {
    if (!groups[f.group]) groups[f.group] = [];
    groups[f.group].push({ ...f, override: overrides[f.path] || '' });
  }
  return {
    groups: Object.entries(groups).map(([name, fields]) => ({ name, fields })),
    total: Object.keys(overrides).length
  };
}
