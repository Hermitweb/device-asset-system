import { Router } from 'express';
import db from '../db.js';
import { auth, requireRole } from './auth.js';
import { logOperation } from '../logger.js';
import { ah } from '../asyncHandler.js';

const router = Router();

// 状态机校验辅助：断言单据当前状态，防止重复审批/非法流转
function expectStatus(row, allowed, label) {
  return allowed.includes(row?.status);
}

// 盘点差异联动：录入差异时自动生成站内预警通知
function notifyInventoryDiff(taskId, item, systemQty, actualQty) {
  try {
    db.prepare(
      "INSERT INTO notifications (type, title, content, related_id) VALUES ('inventory', ?, ?, ?)"
    ).run(
      '盘点差异预警',
      `盘点任务#${taskId} 中资产#${item.asset_id}（${item.asset_name || ''}）账实不符：账存 ${systemQty}，实存 ${actualQty}`,
      taskId
    );
  } catch (e) {
    console.warn('[inventory] 差异通知写入失败:', e.message);
  }
}

router.get('/transfers', auth, (req, res) => {
  const list = db.prepare(`
    SELECT t.*, a.name as asset_name, a.asset_code,
           d1.name as from_dept_name, d2.name as to_dept_name
    FROM asset_transfers t
    LEFT JOIN assets a ON t.asset_id = a.id
    LEFT JOIN departments d1 ON t.from_department_id = d1.id
    LEFT JOIN departments d2 ON t.to_department_id = d2.id
    ORDER BY t.id DESC
  `).all();
  res.json(list);
});

router.post('/transfers', auth, (req, res) => {
  const { asset_id, from_department_id, to_department_id, from_user_id, to_user_id, reason } = req.body;
  const info = db.prepare(`
    INSERT INTO asset_transfers (asset_id, from_department_id, to_department_id, from_user_id, to_user_id, reason, applicant)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    asset_id, from_department_id, to_department_id,
    from_user_id || null, to_user_id || null, reason || '', req.user.username
  );
  logOperation(req.user.id, '新增调拨', `asset:${asset_id}`, `从部门${from_department_id}调拨到部门${to_department_id}，原因：${reason || '无'}`);
  res.json({ id: info.lastInsertRowid });
});

router.put('/transfers/:id/approve', auth, requireRole('admin'), (req, res) => {
  const t = db.prepare('SELECT * FROM asset_transfers WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: '申请不存在' });
  if (!expectStatus(t, ['pending'], '调拨单')) {
    return res.status(400).json({ error: `当前状态为 ${t.status}，仅待审批的调拨单可审批` });
  }
  db.prepare(`
    UPDATE asset_transfers SET status='approved', approver=?, approved_at=datetime('now','localtime') WHERE id=?
  `).run(req.user.username, req.params.id);
  logOperation(req.user.id, '审批调拨', `transfer:${req.params.id}`, `批准调拨申请`);
  res.json({ success: true });
});

router.put('/transfers/:id/complete', auth, requireRole('admin'), (req, res) => {
  const t = db.prepare('SELECT * FROM asset_transfers WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: '申请不存在' });
  if (!expectStatus(t, ['approved'], '调拨单')) {
    return res.status(400).json({ error: `当前状态为 ${t.status}，仅已审批的调拨单可执行完成` });
  }
  const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(t.asset_id);
  if (asset) {
    db.prepare(`
      UPDATE assets
      SET department_id=COALESCE(?, department_id),
          user_id=COALESCE(?, user_id),
          updated_at=datetime('now','localtime')
      WHERE id=?
    `).run(t.to_department_id, t.to_user_id, t.asset_id);
  }
  db.prepare(`
    UPDATE asset_transfers SET status='completed', completed_at=datetime('now','localtime') WHERE id=?
  `).run(req.params.id);
  logOperation(req.user.id, '完成调拨', `transfer:${req.params.id}`, `资产ID:${t.asset_id} 调拨完成`);
  res.json({ success: true });
});

router.get('/repairs', auth, (req, res) => {
  const list = db.prepare(`
    SELECT r.*, a.name as asset_name, a.asset_code
    FROM asset_repairs r
    LEFT JOIN assets a ON r.asset_id = a.id
    ORDER BY r.id DESC
  `).all();
  res.json(list);
});

router.post('/repairs', auth, (req, res) => {
  const { asset_id, description } = req.body;
  const info = db.prepare(`
    INSERT INTO asset_repairs (asset_id, description, applicant)
    VALUES (?, ?, ?)
  `).run(asset_id, description || '', req.user.username);
  logOperation(req.user.id, '新增维修', `asset:${asset_id}`, `报修描述：${description || '无'}`);
  res.json({ id: info.lastInsertRowid });
});

router.put('/repairs/:id/handle', auth, (req, res) => {
  const r = db.prepare('SELECT * FROM asset_repairs WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: '维修单不存在' });
  if (!expectStatus(r, ['pending'], '维修单')) {
    return res.status(400).json({ error: `当前状态为 ${r.status}，仅待处理的维修单可开始处理` });
  }
  const { handler, repair_cost, remark } = req.body;
  db.prepare(`
    UPDATE asset_repairs
    SET status='processing', handler=?, repair_cost=?, remark=?
    WHERE id=?
  `).run(handler || req.user.username, repair_cost || 0, remark || '', req.params.id);
  logOperation(req.user.id, '处理维修', `repair:${req.params.id}`, `维修人：${handler || req.user.username}，费用：${repair_cost || 0}`);
  res.json({ success: true });
});

router.put('/repairs/:id/complete', auth, (req, res) => {
  const r = db.prepare('SELECT * FROM asset_repairs WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: '维修单不存在' });
  if (!expectStatus(r, ['processing'], '维修单')) {
    return res.status(400).json({ error: `当前状态为 ${r.status}，仅处理中的维修单可完成` });
  }
  db.prepare(`
    UPDATE asset_repairs SET status='completed', completed_at=datetime('now','localtime') WHERE id=?
  `).run(req.params.id);
  db.prepare(`
    UPDATE assets SET status='in_use', updated_at=datetime('now','localtime') WHERE id=?
  `).run(req.body.asset_id);
  logOperation(req.user.id, '完成维修', `repair:${req.params.id}`, `维修完成，资产ID：${req.body.asset_id}`);
  res.json({ success: true });
});

router.get('/scraps', auth, (req, res) => {
  const list = db.prepare(`
    SELECT s.*, a.name as asset_name, a.asset_code
    FROM asset_scraps s
    LEFT JOIN assets a ON s.asset_id = a.id
    ORDER BY s.id DESC
  `).all();
  res.json(list);
});

router.post('/scraps', auth, (req, res) => {
  const { asset_id, reason } = req.body;
  const info = db.prepare(`
    INSERT INTO asset_scraps (asset_id, reason, applicant)
    VALUES (?, ?, ?)
  `).run(asset_id, reason || '', req.user.username);
  logOperation(req.user.id, '申请报废', `asset:${asset_id}`, `报废原因：${reason || '无'}`);
  res.json({ id: info.lastInsertRowid });
});

router.put('/scraps/:id/approve', auth, requireRole('admin'), (req, res) => {
  const s = db.prepare('SELECT * FROM asset_scraps WHERE id = ?').get(req.params.id);
  if (!s) return res.status(404).json({ error: '申请不存在' });
  if (!expectStatus(s, ['pending'], '报废单')) {
    return res.status(400).json({ error: `当前状态为 ${s.status}，仅待审批的报废单可审批` });
  }
  db.prepare(`
    UPDATE asset_scraps SET status='approved', approver=?, approved_at=datetime('now','localtime') WHERE id=?
  `).run(req.user.username, req.params.id);
  if (s.asset_id) {
    db.prepare(`UPDATE assets SET status='scrapped', updated_at=datetime('now','localtime') WHERE id=?`)
      .run(s.asset_id);
  }
  logOperation(req.user.id, '批准报废', `scrap:${req.params.id}`, `资产ID：${s.asset_id} 已报废`);
  res.json({ success: true });
});

router.get('/inventory', auth, (req, res) => {
  const list = db.prepare('SELECT * FROM inventory_tasks ORDER BY id DESC').all();
  res.json(list);
});

router.post('/inventory', auth, (req, res) => {
  const { name, description, scope } = req.body;
  const info = db.prepare(`
    INSERT INTO inventory_tasks (name, description, scope, creator)
    VALUES (?, ?, ?, ?)
  `).run(name, description || '', scope || '', req.user.username);

  if (scope === 'all') {
    const assets = db.prepare('SELECT id, actual_quantity FROM assets WHERE deleted_at IS NULL').all();
    const insert = db.prepare(`
      INSERT INTO inventory_items (task_id, asset_id, system_quantity, result)
      VALUES (?, ?, ?, 'pending')
    `);
    const insertAll = db.transaction((items) => {
      for (const a of items) insert.run(info.lastInsertRowid, a.id, a.actual_quantity);
    });
    insertAll(assets);
  }
  logOperation(req.user.id, '新增盘点', `inventory:${info.lastInsertRowid}`, `盘点名称：${name}，范围：${scope}`);
  res.json({ id: info.lastInsertRowid });
});

router.put('/inventory/:id/complete', auth, (req, res) => {
  db.prepare(`
    UPDATE inventory_tasks SET status='completed', completed_at=datetime('now','localtime') WHERE id=?
  `).run(req.params.id);
  logOperation(req.user.id, '完成盘点', `inventory:${req.params.id}`, `盘点任务完成`);
  res.json({ success: true });
});

router.get('/inventory/:id/items', auth, (req, res) => {
  const items = db.prepare(`
    SELECT ii.*, a.name as asset_name, a.asset_code, a.card_code, a.location_id,
           l.name as location_name, a.status as asset_status
    FROM inventory_items ii
    LEFT JOIN assets a ON ii.asset_id = a.id
    LEFT JOIN locations l ON a.location_id = l.id
    WHERE ii.task_id = ?
    ORDER BY ii.id
  `).all(req.params.id);
  res.json(items);
});

router.put('/inventory/items/:id', auth, (req, res) => {
  const { actual_quantity, operator } = req.body;
  const item = db.prepare(`
    SELECT ii.*, a.name as asset_name FROM inventory_items ii
    LEFT JOIN assets a ON ii.asset_id = a.id
    WHERE ii.id = ?
  `).get(req.params.id);
  if (!item) return res.status(404).json({ error: '盘点明细不存在' });
  const q = Number(actual_quantity);
  if (!Number.isFinite(q) || q < 0) {
    return res.status(400).json({ error: '实存数量必须为非负数字' });
  }
  const result = q === item.system_quantity ? 'consistent' : 'diff';
  db.prepare(`
    UPDATE inventory_items
    SET actual_quantity=?, result=?, operator=?, operated_at=datetime('now','localtime')
    WHERE id=?
  `).run(q, result, operator || req.user.username, req.params.id);
  if (result === 'diff') {
    notifyInventoryDiff(item.task_id, item, item.system_quantity, q);
  }
  res.json({ success: true, result });
});

router.get('/reports/summary', auth, (req, res) => {
  const totalAssets = db.prepare('SELECT COUNT(*) as c FROM assets WHERE deleted_at IS NULL').get().c;
  const totalValue = db.prepare('SELECT COALESCE(SUM(original_value),0) as v FROM assets WHERE deleted_at IS NULL').get().v;
  const byStatus = db.prepare(`
    SELECT status, COUNT(*) as count FROM assets WHERE deleted_at IS NULL GROUP BY status
  `).all();
  const byCategory = db.prepare(`
    SELECT c.name as name, COUNT(a.id) as count
    FROM categories c LEFT JOIN assets a ON c.id = a.category_id AND a.deleted_at IS NULL
    GROUP BY c.id, c.name
  `).all();
  const byDepartment = db.prepare(`
    SELECT d.name as name, COUNT(a.id) as count
    FROM departments d LEFT JOIN assets a ON d.id = a.department_id AND a.deleted_at IS NULL
    GROUP BY d.id, d.name
  `).all();
  res.json({
    totalAssets,
    totalValue,
    byStatus,
    byCategory,
    byDepartment
  });
});

router.get('/logs', auth, (req, res) => {
  const { action, target, keyword, start_date, end_date, page = 1, page_size = 20 } = req.query;
  const conditions = [];
  const params = [];

  if (action && action.trim()) { conditions.push('l.action = ?'); params.push(action); }
  if (target && target.trim()) { conditions.push('l.target LIKE ?'); params.push(`%${target}%`); }
  if (keyword && keyword.trim()) {
    conditions.push('(l.detail LIKE ? OR l.action LIKE ? OR l.target LIKE ? OR u.real_name LIKE ?)');
    const k = `%${keyword}%`;
    params.push(k, k, k, k);
  }
  if (start_date && start_date.trim()) { conditions.push('l.created_at >= ?'); params.push(start_date); }
  if (end_date && end_date.trim()) { conditions.push('l.created_at <= ?'); params.push(end_date + ' 23:59:59'); }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const total = db.prepare(`
    SELECT COUNT(*) as c FROM operation_logs l
    LEFT JOIN users u ON l.user_id = u.id
    ${where}
  `).get(...params).c;

  const offset = (page - 1) * page_size;
  const list = db.prepare(`
    SELECT l.*, u.real_name as user_name
    FROM operation_logs l
    LEFT JOIN users u ON l.user_id = u.id
    ${where}
    ORDER BY l.id DESC
    LIMIT ? OFFSET ?
  `).all(...params, page_size, offset);

  res.json({ total, list, page: Number(page), page_size: Number(page_size) });
});

router.get('/logs/actions', auth, (req, res) => {
  const rows = db.prepare("SELECT DISTINCT action FROM operation_logs WHERE action IS NOT NULL AND action != '' ORDER BY action").all();
  res.json(rows.map(r => r.action));
});

router.delete('/logs/:id', auth, (req, res) => {
  db.prepare('DELETE FROM operation_logs WHERE id = ?').run(req.params.id);
  logOperation(req.user.id, '删除日志', `log:${req.params.id}`, `删除了一条操作日志`);
  res.json({ success: true });
});

router.delete('/logs', auth, (req, res) => {
  db.prepare('DELETE FROM operation_logs').run();
  logOperation(req.user.id, '清空日志', 'logs', '清空了所有操作日志');
  res.json({ success: true });
});

export default router;
