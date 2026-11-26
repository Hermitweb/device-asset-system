import { Router } from 'express';
import { auth } from './auth.js';
import { getCurrentDb } from '../dbManager.js';

const router = Router();

router.get('/warnings', auth, (req, res) => {
  const d = getCurrentDb();

  let warningsEnabled = true;
  try {
    const cfg = d.prepare("SELECT value FROM system_configs WHERE [key] = 'warnings_enabled'").get();
    if (cfg) {
      warningsEnabled = String(cfg.value) !== 'false' && String(cfg.value) !== '0';
    }
  } catch {}

  if (!warningsEnabled) {
    return res.json({ total: 0, warnings: [], disabled: true });
  }

  const closedKey = `closed_warnings_${req.user.id}`;
  let closedIds = [];
  try {
    const closedCfg = d.prepare("SELECT value FROM system_configs WHERE [key] = ?").get(closedKey);
    if (closedCfg && closedCfg.value) {
      try { closedIds = JSON.parse(closedCfg.value); } catch { closedIds = []; }
    }
  } catch {}
  const closedSet = new Set(closedIds.map(String));

  const warnings = [];
  const today = new Date();
  const thirtyDaysLater = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  
  try {
    const assets = d.prepare(`
      SELECT a.*, c.name as category_name, c.useful_life
      FROM assets a
      LEFT JOIN categories c ON a.category_id = c.id
      WHERE a.status = 'in_use' AND a.deleted_at IS NULL
    `).all();
    
    for (const asset of assets) {
      if (asset.purchase_date) {
        const purchaseDate = new Date(asset.purchase_date);
        const usefulLife = asset.useful_life || 0;
        const endDate = new Date(purchaseDate.getTime() + usefulLife * 365 * 24 * 60 * 60 * 1000);
        
        if (endDate <= today) {
          warnings.push({
            type: 'depreciation',
            level: 'high',
            asset_id: asset.id,
            asset_code: asset.asset_code,
            asset_name: asset.name,
            message: `资产已使用超过预计使用年限（${usefulLife}年）`,
            detail: `购入日期: ${asset.purchase_date}, 预计使用年限: ${usefulLife}年`,
            created_at: today.toISOString()
          });
        } else if (endDate <= thirtyDaysLater) {
          const daysLeft = Math.ceil((endDate - today) / (24 * 60 * 60 * 1000));
          warnings.push({
            type: 'depreciation',
            level: 'medium',
            asset_id: asset.id,
            asset_code: asset.asset_code,
            asset_name: asset.name,
            message: `资产将在${daysLeft}天后到达预计使用年限`,
            detail: `购入日期: ${asset.purchase_date}, 预计使用年限: ${usefulLife}年`,
            created_at: today.toISOString()
          });
        }
      }
    }
  } catch (e) {
    console.error('Depreciation check error:', e.message);
  }
  
  try {
    const pendingRepairs = d.prepare(`
      SELECT r.*, a.asset_code, a.name as asset_name
      FROM asset_repairs r
      LEFT JOIN assets a ON r.asset_id = a.id
      WHERE r.status = 'pending' AND r.created_at <= datetime('now', '-7 days')
    `).all();
    
    for (const repair of pendingRepairs) {
      warnings.push({
        type: 'repair',
        level: 'medium',
        asset_id: repair.asset_id,
        asset_code: repair.asset_code,
        asset_name: repair.asset_name,
        message: `维修申请已提交超过7天未处理`,
        detail: `维修ID: ${repair.id}, 提交时间: ${repair.created_at}`,
        created_at: today.toISOString()
      });
    }
  } catch (e) {
    console.error('Repair check error:', e.message);
  }
  
  try {
    const pendingScraps = d.prepare(`
      SELECT s.*, a.asset_code, a.name as asset_name
      FROM asset_scraps s
      LEFT JOIN assets a ON s.asset_id = a.id
      WHERE s.status = 'pending' AND s.applied_at <= datetime('now', '-7 days')
    `).all();
    
    for (const scrap of pendingScraps) {
      warnings.push({
        type: 'scrap',
        level: 'medium',
        asset_id: scrap.asset_id,
        asset_code: scrap.asset_code,
        asset_name: scrap.asset_name,
        message: `报废申请已提交超过7天未审批`,
        detail: `报废ID: ${scrap.id}, 提交时间: ${scrap.applied_at}`,
        created_at: today.toISOString()
      });
    }
  } catch (e) {
    console.error('Scrap check error:', e.message);
  }
  
  try {
    const pendingTransfers = d.prepare(`
      SELECT t.*, a.asset_code, a.name as asset_name
      FROM asset_transfers t
      LEFT JOIN assets a ON t.asset_id = a.id
      WHERE t.status = 'pending' AND t.applied_at <= datetime('now', '-7 days')
    `).all();
    
    for (const transfer of pendingTransfers) {
      warnings.push({
        type: 'transfer',
        level: 'low',
        asset_id: transfer.asset_id,
        asset_code: transfer.asset_code,
        asset_name: transfer.asset_name,
        message: `调拨申请已提交超过7天未审批`,
        detail: `调拨ID: ${transfer.id}, 提交时间: ${transfer.applied_at}`,
        created_at: today.toISOString()
      });
    }
  } catch (e) {
    console.error('Transfer check error:', e.message);
  }
  
  try {
    const idleAssets = d.prepare(`
      SELECT a.*, c.name as category_name
      FROM assets a
      LEFT JOIN categories c ON a.category_id = c.id
      WHERE a.status = 'idle' AND a.deleted_at IS NULL AND a.updated_at <= datetime('now', '-30 days')
    `).all();
    
    for (const asset of idleAssets) {
      warnings.push({
        type: 'idle',
        level: 'low',
        asset_id: asset.id,
        asset_code: asset.asset_code,
        asset_name: asset.name,
        message: `资产闲置超过30天`,
        detail: `最后更新时间: ${asset.updated_at}`,
        created_at: today.toISOString()
      });
    }
  } catch (e) {
    console.error('Idle check error:', e.message);
  }
  
  res.json({
    total: warnings.length,
    disabled: false,
    warnings: warnings
      .filter(w => !closedSet.has(`${w.type}_${w.asset_id}`))
      .sort((a, b) => {
        const levelOrder = { high: 0, medium: 1, low: 2 };
        return levelOrder[a.level] - levelOrder[b.level];
      })
  });
});

router.post('/close', auth, (req, res) => {
  const d = getCurrentDb();
  const { warningKeys } = req.body || {};
  if (!Array.isArray(warningKeys)) {
    return res.status(400).json({ error: 'warningKeys 必须是数组' });
  }
  const userId = req.user.id;
  const closedKey = `closed_warnings_${userId}`;
  let closedIds = [];
  try {
    const existing = d.prepare("SELECT value FROM system_configs WHERE [key] = ?").get(closedKey);
    if (existing && existing.value) {
      try { closedIds = JSON.parse(existing.value); } catch { closedIds = []; }
    }
  } catch {}
  const merged = [...new Set([...closedIds, ...warningKeys])];
  try {
    const sql = d.prepare(
      "INSERT INTO system_configs ([key], value, updated_at) VALUES (?, ?, datetime('now','localtime')) ON CONFLICT([key]) DO UPDATE SET value=excluded.value, updated_at=datetime('now','localtime')"
    );
    sql.run(closedKey, JSON.stringify(merged));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
  res.json({ success: true, closedCount: merged.length });
});

router.post('/close-all', auth, (req, res) => {
  const d = getCurrentDb();
  const userId = req.user.id;
  const closedKey = `closed_warnings_${userId}`;

  let warningsEnabled = true;
  try {
    const cfg = d.prepare("SELECT value FROM system_configs WHERE [key] = 'warnings_enabled'").get();
    if (cfg) warningsEnabled = String(cfg.value) !== 'false';
  } catch {}
  if (!warningsEnabled) {
    return res.json({ success: true, skipped: 'disabled' });
  }

  const current = [];
  const today = new Date();
  const thirtyDaysLater = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);

  try {
    const assets = d.prepare("SELECT a.*, c.name as category_name, c.useful_life FROM assets a LEFT JOIN categories c ON a.category_id = c.id WHERE a.status = 'in_use' AND a.deleted_at IS NULL").all();
    for (const asset of assets) {
      if (asset.purchase_date) {
        const pd = new Date(asset.purchase_date);
        const end = new Date(pd.getTime() + (asset.useful_life || 0) * 365 * 24 * 60 * 60 * 1000);
        if (end <= thirtyDaysLater) current.push(`depreciation_${asset.id}`);
      }
    }
  } catch {}
  try {
    const repairs = d.prepare("SELECT r.*, a.id as asset_id FROM asset_repairs r LEFT JOIN assets a ON r.asset_id = a.id WHERE r.status = 'pending' AND r.created_at <= datetime('now', '-7 days')").all();
    repairs.forEach(r => { if (r.asset_id) current.push(`repair_${r.asset_id}`); });
  } catch {}
  try {
    const scraps = d.prepare("SELECT s.*, a.id as asset_id FROM asset_scraps s LEFT JOIN assets a ON s.asset_id = a.id WHERE s.status = 'pending' AND s.applied_at <= datetime('now', '-7 days')").all();
    scraps.forEach(s => { if (s.asset_id) current.push(`scrap_${s.asset_id}`); });
  } catch {}
  try {
    const transfers = d.prepare("SELECT t.*, a.id as asset_id FROM asset_transfers t LEFT JOIN assets a ON t.asset_id = a.id WHERE t.status = 'pending' AND t.applied_at <= datetime('now', '-7 days')").all();
    transfers.forEach(t => { if (t.asset_id) current.push(`transfer_${t.asset_id}`); });
  } catch {}
  try {
    const idle = d.prepare("SELECT a.* FROM assets a WHERE a.status = 'idle' AND a.deleted_at IS NULL AND a.updated_at <= datetime('now', '-30 days')").all();
    idle.forEach(a => { current.push(`idle_${a.id}`); });
  } catch {}

  let closedIds = [];
  try {
    const existing = d.prepare("SELECT value FROM system_configs WHERE [key] = ?").get(closedKey);
    if (existing && existing.value) {
      try { closedIds = JSON.parse(existing.value); } catch { closedIds = []; }
    }
  } catch {}
  const merged = [...new Set([...closedIds, ...current])];
  try {
    const sql = d.prepare(
      "INSERT INTO system_configs ([key], value, updated_at) VALUES (?, ?, datetime('now','localtime')) ON CONFLICT([key]) DO UPDATE SET value=excluded.value, updated_at=datetime('now','localtime')"
    );
    sql.run(closedKey, JSON.stringify(merged));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
  res.json({ success: true, closedCount: current.length });
});

router.post('/reset-closed', auth, (req, res) => {
  const d = getCurrentDb();
  const userId = req.user.id;
  const closedKey = `closed_warnings_${userId}`;
  try {
    d.prepare("DELETE FROM system_configs WHERE [key] = ?").run(closedKey);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
  res.json({ success: true });
});

router.get('/summary', auth, (req, res) => {
  const d = getCurrentDb();
  const summary = {
    pending_repairs: 0,
    pending_scraps: 0,
    pending_transfers: 0,
    idle_assets: 0,
    total_assets: 0,
    in_use: 0,
    idle: 0,
    repair: 0,
    scrapped: 0
  };
  
  try {
    // 与仪表盘/报表/系统设置保持一致：软删除资产不计入预警汇总
    summary.total_assets = d.prepare('SELECT COUNT(*) as c FROM assets WHERE deleted_at IS NULL').get()?.c || 0;
    summary.in_use = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status='in_use' AND deleted_at IS NULL").get()?.c || 0;
    summary.idle = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status='idle' AND deleted_at IS NULL").get()?.c || 0;
    summary.repair = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status='repair' AND deleted_at IS NULL").get()?.c || 0;
    summary.scrapped = d.prepare("SELECT COUNT(*) as c FROM assets WHERE status='scrapped' AND deleted_at IS NULL").get()?.c || 0;
    
    summary.pending_repairs = d.prepare("SELECT COUNT(*) as c FROM asset_repairs WHERE status='pending'").get()?.c || 0;
    summary.pending_scraps = d.prepare("SELECT COUNT(*) as c FROM asset_scraps WHERE status='pending'").get()?.c || 0;
    summary.pending_transfers = d.prepare("SELECT COUNT(*) as c FROM asset_transfers WHERE status='pending'").get()?.c || 0;
  } catch (e) {
    console.error('Summary error:', e.message);
  }
  
  res.json(summary);
});

export default router;