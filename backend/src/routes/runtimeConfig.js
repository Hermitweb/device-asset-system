// 运行时配置管理 API（仅管理员）
// 提供分组配置列表、批量保存、单项重置、全部重置、配置中心重载。
import { Router } from 'express';
import { auth } from './auth.js';
import {
  DEFINITIONS,
  listConfigs,
  setConfigs,
  resetConfigs,
  reloadConfig,
  validateConfigValue
} from '../configCenter.js';
import {
  listDisplayFields,
  getDisplayOverrides,
  setDisplayOverrides,
  resetDisplayOverrides
} from '../displayOverride.js';
import { logSecurity, SEC_EVENTS } from '../audit.js';

const router = Router();

function adminOnly(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: '仅管理员可管理运行时配置' });
  }
  next();
}

/** 获取全部分组配置（敏感值不回显） */
router.get('/list', auth, adminOnly, (req, res) => {
  res.json(listConfigs());
});

/** 获取配置定义（含校验规则），供前端动态生成控件 */
router.get('/definitions', auth, adminOnly, (req, res) => {
  res.json({ definitions: DEFINITIONS });
});

/** 校验单个值（不写入），用于前端即时校验 */
router.post('/validate', auth, adminOnly, (req, res) => {
  const { key, value } = req.body || {};
  if (!key) return res.status(400).json({ error: '缺少配置项 key' });
  const error = validateConfigValue(key, value);
  res.json({ valid: !error, error: error || null });
});

/** 批量保存配置 */
router.put('/values', auth, adminOnly, (req, res) => {
  try {
    const result = setConfigs(req.body?.values || req.body);
    logSecurity(SEC_EVENTS.SENSITIVE, req, '更新运行时配置: ' + Object.keys(result.updated).join(','), req.user.id, req.user.username);
    res.json({
      success: true,
      ...result,
      message: result.restartRequired.length
        ? `已保存 ${result.updated.length} 项配置，其中 ${result.restartRequired.length} 项需重启服务后生效`
        : `已保存 ${result.updated.length} 项配置，即时生效`
    });
  } catch (e) {
    res.status(e.validationErrors ? 400 : 500).json({
      error: e.message,
      validationErrors: e.validationErrors || undefined
    });
  }
});

/** 重置指定配置（传 keys 数组），不传则重置全部 */
router.post('/reset', auth, adminOnly, (req, res) => {
  try {
    const result = resetConfigs(req.body?.keys);
    res.json({
      success: true,
      ...result,
      message: `已重置 ${result.reset.length} 项配置为环境变量/默认值`
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** 从数据库重载配置缓存（多实例场景下手动同步） */
router.post('/reload', auth, adminOnly, (req, res) => {
  try {
    const count = reloadConfig();
    res.json({ success: true, count, message: `已从数据库重载 ${count} 项配置` });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---- 显示覆盖（只读展示项的自定义文本）----

/** 获取可覆盖字段目录（含当前覆盖值） */
router.get('/display-fields', auth, adminOnly, (req, res) => {
  res.json(listDisplayFields());
});

/** 获取当前覆盖映射 */
router.get('/display-overrides', auth, adminOnly, (req, res) => {
  res.json(getDisplayOverrides());
});

/** 批量设置显示覆盖（空文本表示清除该项） */
router.put('/display-overrides', auth, adminOnly, (req, res) => {
  try {
    const values = req.body?.overrides || req.body;
    const result = setDisplayOverrides(values);
    logSecurity(SEC_EVENTS.SENSITIVE, req, '更新显示覆盖: ' + Object.keys(result.updated).join(','), req.user.id, req.user.username);
    res.json({ success: true, message: `已更新 ${result.updated.length} 项显示覆盖（即时生效）`, ...result });
  } catch (e) {
    res.status(e.validationErrors ? 400 : 500).json({
      error: e.message,
      validationErrors: e.validationErrors || undefined
    });
  }
});

/** 重置显示覆盖（传 paths 数组则重置指定项，否则全部） */
router.post('/display-overrides/reset', auth, adminOnly, (req, res) => {
  try {
    const result = resetDisplayOverrides(req.body?.paths);
    res.json({ success: true, message: `已重置 ${result.reset.length} 项显示覆盖，恢复真实值`, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
