import { Router } from 'express';
import { auth, requireRole, requirePermission } from './auth.js';
import { getCurrentDb } from '../dbManager.js';
import { logOperation } from '../logger.js';

const router = Router();

function parseIds(arr) {
  if (!Array.isArray(arr)) return null;
  const ids = arr.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return ids.length ? ids : null;
}

router.post('/assets/status', auth, requirePermission('assets:batch'), (req, res) => {
  const d = getCurrentDb();
  const { status } = req.body;

  const ids = parseIds(req.body.asset_ids);
  if (!ids) {
    return res.status(400).json({ error: '请选择要批量更新的资产' });
  }

  if (!status) {
    return res.status(400).json({ error: '请指定目标状态' });
  }

  const validStatuses = ['in_use', 'idle', 'repair', 'scrapped'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: '无效的状态值' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const result = d.prepare(`UPDATE assets SET status = ? WHERE id IN (${placeholders})`)
    .run(status, ...ids);

  logOperation(req.user.id, '批量更新状态', `assets:${ids.length}个`, `更新状态为: ${status}`);
  
  res.json({ 
    success: true, 
    updated: result.changes,
    message: `成功更新 ${result.changes} 条资产状态`
  });
});

router.post('/assets/department', auth, requirePermission('assets:batch'), (req, res) => {
  const d = getCurrentDb();
  const { department_id } = req.body;
  const ids = parseIds(req.body.asset_ids);
  if (!ids) {
    return res.status(400).json({ error: '请选择要批量更新的资产' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const result = d.prepare(`UPDATE assets SET department_id = ? WHERE id IN (${placeholders})`)
    .run(department_id || null, ...ids);

  logOperation(req.user.id, '批量更新部门', `assets:${ids.length}个`, `更新部门ID: ${department_id}`);
  
  res.json({ 
    success: true, 
    updated: result.changes,
    message: `成功更新 ${result.changes} 条资产的部门归属`
  });
});

router.post('/assets/location', auth, requirePermission('assets:batch'), (req, res) => {
  const d = getCurrentDb();
  const { location_id } = req.body;
  const ids = parseIds(req.body.asset_ids);
  if (!ids) {
    return res.status(400).json({ error: '请选择要批量更新的资产' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const result = d.prepare(`UPDATE assets SET location_id = ? WHERE id IN (${placeholders})`)
    .run(location_id || null, ...ids);

  logOperation(req.user.id, '批量更新存放地点', `assets:${ids.length}个`, `更新地点ID: ${location_id}`);
  
  res.json({ 
    success: true, 
    updated: result.changes,
    message: `成功更新 ${result.changes} 条资产的存放地点`
  });
});

router.post('/assets/delete', auth, requirePermission('assets:delete'), (req, res) => {
  const d = getCurrentDb();
  const ids = parseIds(req.body.asset_ids);
  if (!ids) {
    return res.status(400).json({ error: '请选择要删除的资产' });
  }

  const placeholders = ids.map(() => '?').join(',');
  const result = d.prepare(`UPDATE assets SET deleted_at = datetime('now','localtime') WHERE id IN (${placeholders}) AND deleted_at IS NULL`)
    .run(...ids);

  logOperation(req.user.id, '批量删除资产', `assets:${ids.length}个`, '批量删除操作');
  
  res.json({ 
    success: true, 
    deleted: result.changes,
    message: `成功删除 ${result.changes} 条资产`
  });
});

router.post('/assets/tag', auth, requirePermission('assets:batch'), (req, res) => {
  const d = getCurrentDb();
  const { tag_name, action } = req.body;
  const ids = parseIds(req.body.asset_ids);

  if (!ids) {
    return res.status(400).json({ error: '请选择要操作的资产' });
  }

  if (!tag_name) {
    return res.status(400).json({ error: '请指定标签名称' });
  }

  if (!action || !['add', 'remove', 'set'].includes(action)) {
    return res.status(400).json({ error: '无效的操作类型' });
  }

  try {
    // remark 为自由文本字段，可能不是 JSON；解析失败时保留原文到 text 字段
    const readTags = (remark) => {
      if (!remark) return { tags: [] };
      try {
        const parsed = JSON.parse(remark);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { ...parsed, tags: Array.isArray(parsed.tags) ? parsed.tags : [] };
        }
      } catch {}
      return { tags: [], text: remark };
    };
    const writeTags = (assetId, tags) =>
      d.prepare('UPDATE assets SET remark = ? WHERE id = ?').run(JSON.stringify(tags), assetId);

    if (action === 'add') {
      for (const assetId of ids) {
        const existing = d.prepare('SELECT remark FROM assets WHERE id = ?').get(assetId);
        const tags = readTags(existing?.remark);
        if (!tags.tags.includes(tag_name)) {
          tags.tags.push(tag_name);
          writeTags(assetId, tags);
        }
      }
    } else if (action === 'remove') {
      for (const assetId of ids) {
        const existing = d.prepare('SELECT remark FROM assets WHERE id = ?').get(assetId);
        const tags = readTags(existing?.remark);
        if (tags.tags.length || tags.text !== undefined) {
          tags.tags = tags.tags.filter(t => t !== tag_name);
          writeTags(assetId, tags);
        }
      }
    } else if (action === 'set') {
      // 前端 Assets.vue 批量打标签使用 set（tag_name 为逗号分隔的多标签）
      const list = tag_name.split(',').map((t) => t.trim()).filter(Boolean);
      for (const assetId of ids) {
        const existing = d.prepare('SELECT remark FROM assets WHERE id = ?').get(assetId);
        const tags = readTags(existing?.remark);
        tags.tags = list;
        writeTags(assetId, tags);
      }
    }

    logOperation(req.user.id, `批量${action === 'add' ? '添加' : action === 'remove' ? '移除' : '设置'}标签`,
      `assets:${ids.length}个`, `标签: ${tag_name}`);
    
    res.json({ 
      success: true, 
      message: `成功${action === 'add' ? '添加' : action === 'remove' ? '移除' : '设置'}标签`
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/assets/tags', auth, (req, res) => {
  const d = getCurrentDb();
  try {
    const assets = d.prepare("SELECT remark FROM assets WHERE remark IS NOT NULL AND remark != ''").all();
    const tagSet = new Set();
    
    for (const asset of assets) {
      try {
        const tags = JSON.parse(asset.remark);
        if (tags.tags) {
          tags.tags.forEach(t => tagSet.add(t));
        }
      } catch {}
    }
    
    res.json({ tags: Array.from(tagSet).sort() });
  } catch (e) {
    res.json({ tags: [] });
  }
});

router.get('/assets/by-tag', auth, (req, res) => {
  const d = getCurrentDb();
  const { tag } = req.query;
  
  if (!tag) {
    return res.status(400).json({ error: '请指定标签' });
  }
  
  try {
    const assets = d.prepare("SELECT * FROM assets WHERE remark IS NOT NULL AND remark != ''").all();
    const filtered = [];
    
    for (const asset of assets) {
      try {
        const tags = JSON.parse(asset.remark);
        if (tags.tags && tags.tags.includes(tag)) {
          filtered.push(asset);
        }
      } catch {}
    }
    
    res.json({ total: filtered.length, list: filtered });
  } catch (e) {
    res.json({ total: 0, list: [] });
  }
});

export default router;