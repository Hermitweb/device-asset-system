import { Router } from 'express';
import db from '../db.js';
import { auth } from './auth.js';
import { logOperation } from '../logger.js';

const router = Router();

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

router.put('/transfers/:id/approve', auth, (req, res) => {
  const t = db.prepare('SELECT * FROM asset_transfers WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: '申请不存在' });
  db.prepare(`
    UPDATE asset_transfers SET status='approved', approver=?, approved_at=datetime('now','localtime') WHERE id=?
  `).run(req.user.username, req.params.id);
  logOperation(req.user.id, '审批调拨', `transfer:${req.params.id}`, `批准调拨申请`);
  res.json({ success: true });
});

router.put('/transfers/:id/complete', auth, (req, res) => {
  const t = db.prepare('SELECT * FROM asset_transfers WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: '申请不存在' });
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

router.put('/scraps/:id/approve', auth, (req, res) => {
  const s = db.prepare('SELECT * FROM asset_scraps WHERE id = ?').get(req.params.id);
  if (!s) return res.status(404).json({ error: '申请不存在' });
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
    const assets = db.prepare('SELECT id, actual_quantity FROM assets').all();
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
  const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(req.params.id);
  const result = actual_quantity === item.system_quantity ? 'consistent' : 'diff';
  db.prepare(`
    UPDATE inventory_items
    SET actual_quantity=?, result=?, operator=?, operated_at=datetime('now','localtime')
    WHERE id=?
  `).run(actual_quantity, result, operator || req.user.username, req.params.id);
  res.json({ success: true });
});

router.get('/reports/summary', auth, (req, res) => {
  const totalAssets = db.prepare('SELECT COUNT(*) as c FROM assets').get().c;
  const totalValue = db.prepare('SELECT COALESCE(SUM(original_value),0) as v FROM assets').get().v;
  const byStatus = db.prepare(`
    SELECT status, COUNT(*) as count FROM assets GROUP BY status
  `).all();
  const byCategory = db.prepare(`
    SELECT c.name as name, COUNT(a.id) as count
    FROM categories c LEFT JOIN assets a ON c.id = a.category_id
    GROUP BY c.id, c.name
  `).all();
  const byDepartment = db.prepare(`
    SELECT d.name as name, COUNT(a.id) as count
    FROM departments d LEFT JOIN assets a ON d.id = a.department_id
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
