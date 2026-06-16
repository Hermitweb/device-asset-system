import { Router } from 'express';
import { auth } from './auth.js';
import { getCurrentDb } from '../dbManager.js';
import { logOperation } from '../logger.js';

const router = Router();

router.post('/assets/status', auth, (req, res) => {
  const d = getCurrentDb();
  const { asset_ids, status } = req.body;
  
  if (!asset_ids || !Array.isArray(asset_ids) || asset_ids.length === 0) {
    return res.status(400).json({ error: '请选择要批量更新的资产' });
  }
  
  if (!status) {
    return res.status(400).json({ error: '请指定目标状态' });
  }
  
  const validStatuses = ['in_use', 'idle', 'repair', 'scrapped'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: '无效的状态值' });
  }
  
  const placeholders = asset_ids.map(() => '?').join(',');
  const result = d.prepare(`UPDATE assets SET status = ? WHERE id IN (${placeholders})`)
    .run(status, ...asset_ids);
  
  logOperation(req.user.id, '批量更新状态', `assets:${asset_ids.length}个`, `更新状态为: ${status}`);
  
  res.json({ 
    success: true, 
    updated: result.changes,
    message: `成功更新 ${result.changes} 条资产状态`
  });
});

router.post('/assets/department', auth, (req, res) => {
  const d = getCurrentDb();
  const { asset_ids, department_id } = req.body;
  
  if (!asset_ids || !Array.isArray(asset_ids) || asset_ids.length === 0) {
    return res.status(400).json({ error: '请选择要批量更新的资产' });
  }
  
  const placeholders = asset_ids.map(() => '?').join(',');
  const result = d.prepare(`UPDATE assets SET department_id = ? WHERE id IN (${placeholders})`)
    .run(department_id || null, ...asset_ids);
  
  logOperation(req.user.id, '批量更新部门', `assets:${asset_ids.length}个`, `更新部门ID: ${department_id}`);
  
  res.json({ 
    success: true, 
    updated: result.changes,
    message: `成功更新 ${result.changes} 条资产的部门归属`
  });
});

router.post('/assets/location', auth, (req, res) => {
  const d = getCurrentDb();
  const { asset_ids, location_id } = req.body;
  
  if (!asset_ids || !Array.isArray(asset_ids) || asset_ids.length === 0) {
    return res.status(400).json({ error: '请选择要批量更新的资产' });
  }
  
  const placeholders = asset_ids.map(() => '?').join(',');
  const result = d.prepare(`UPDATE assets SET location_id = ? WHERE id IN (${placeholders})`)
    .run(location_id || null, ...asset_ids);
  
  logOperation(req.user.id, '批量更新存放地点', `assets:${asset_ids.length}个`, `更新地点ID: ${location_id}`);
  
  res.json({ 
    success: true, 
    updated: result.changes,
    message: `成功更新 ${result.changes} 条资产的存放地点`
  });
});

router.post('/assets/delete', auth, (req, res) => {
  const d = getCurrentDb();
  const { asset_ids } = req.body;
  
  if (!asset_ids || !Array.isArray(asset_ids) || asset_ids.length === 0) {
    return res.status(400).json({ error: '请选择要删除的资产' });
  }
  
  const placeholders = asset_ids.map(() => '?').join(',');
  const result = d.prepare(`DELETE FROM assets WHERE id IN (${placeholders})`)
    .run(...asset_ids);
  
  logOperation(req.user.id, '批量删除资产', `assets:${asset_ids.length}个`, '批量删除操作');
  
  res.json({ 
    success: true, 
    deleted: result.changes,
    message: `成功删除 ${result.changes} 条资产`
  });
});

router.post('/assets/tag', auth, (req, res) => {
  const d = getCurrentDb();
  const { asset_ids, tag_name, action } = req.body;
  
  if (!asset_ids || !Array.isArray(asset_ids) || asset_ids.length === 0) {
    return res.status(400).json({ error: '请选择要操作的资产' });
  }
  
  if (!tag_name) {
    return res.status(400).json({ error: '请指定标签名称' });
  }
  
  if (!action || !['add', 'remove', 'set'].includes(action)) {
    return res.status(400).json({ error: '无效的操作类型' });
  }
  
  try {
    const tagTable = `tag_${Date.now()}`;
    
    if (action === 'add') {
      for (const assetId of asset_ids) {
        const existing = d.prepare('SELECT remark FROM assets WHERE id = ?').get(assetId);
        const tags = existing?.remark ? JSON.parse(existing.remark) : [];
        if (!tags.tags) tags.tags = [];
        if (!tags.tags.includes(tag_name)) {
          tags.tags.push(tag_name);
          d.prepare('UPDATE assets SET remark = ? WHERE id = ?').run(JSON.stringify(tags), assetId);
        }
      }
    } else if (action === 'remove') {
      for (const assetId of asset_ids) {
        const existing = d.prepare('SELECT remark FROM assets WHERE id = ?').get(assetId);
        const tags = existing?.remark ? JSON.parse(existing.remark) : [];
        if (tags.tags) {
          tags.tags = tags.tags.filter(t => t !== tag_name);
          d.prepare('UPDATE assets SET remark = ? WHERE id = ?').run(JSON.stringify(tags), assetId);
        }
      }
    }
    
    logOperation(req.user.id, `批量${action === 'add' ? '添加' : action === 'remove' ? '移除' : '设置'}标签`, 
      `assets:${asset_ids.length}个`, `标签: ${tag_name}`);
    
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