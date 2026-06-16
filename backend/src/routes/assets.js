import { Router } from 'express';
import db from '../db.js';
import { auth } from './auth.js';
import QRCode from 'qrcode';
import { nanoid } from 'nanoid';
import { logOperation } from '../logger.js';

const router = Router();

router.get('/', auth, (req, res) => {
  const { keyword, category_id, department_id, status, page = 1, page_size = 20 } = req.query;
  const conditions = [];
  const params = [];

  if (keyword) {
    conditions.push('(a.name LIKE ? OR a.asset_code LIKE ? OR a.card_code LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }
  if (category_id) {
    conditions.push('a.category_id = ?');
    params.push(category_id);
  }
  if (department_id) {
    conditions.push('a.department_id = ?');
    params.push(department_id);
  }
  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) as c FROM assets a ${where}`).get(...params).c;

  const offset = (page - 1) * page_size;
  const assets = db.prepare(`
    SELECT a.*, c.name as category_name, d.name as department_name,
           l.name as location_name, s.name as supplier_name,
           COALESCE(NULLIF(a.user_name, ''), u.real_name) as user_name
    FROM assets a
    LEFT JOIN categories c ON a.category_id = c.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN locations l ON a.location_id = l.id
    LEFT JOIN suppliers s ON a.supplier_id = s.id
    LEFT JOIN users u ON a.user_id = u.id
    ${where}
    ORDER BY a.id DESC
    LIMIT ? OFFSET ?
  `).all(...params, page_size, offset);

  res.json({ total, list: assets });
});

router.get('/by-code/:code', auth, (req, res) => {
  const asset = db.prepare(`
    SELECT a.*, c.name as category_name, d.name as department_name,
           l.name as location_name, s.name as supplier_name
    FROM assets a
    LEFT JOIN categories c ON a.category_id = c.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN locations l ON a.location_id = l.id
    LEFT JOIN suppliers s ON a.supplier_id = s.id
    WHERE a.asset_code = ? OR a.card_code = ?
  `).get(req.params.code, req.params.code);
  if (!asset) return res.status(404).json({ error: '资产不存在' });
  res.json(asset);
});

router.get('/:id/qrcode', auth, async (req, res) => {
  const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(req.params.id);
  if (!asset) return res.status(404).json({ error: '资产不存在' });
  const url = `${req.protocol}://${req.get('host')}/asset/${asset.asset_code}`;
  const qr = await QRCode.toDataURL(url);
  res.json({ qr_code: qr, asset });
});

router.get('/:id', auth, (req, res) => {
  const asset = db.prepare(`
    SELECT a.*, c.name as category_name, d.name as department_name,
           l.name as location_name, s.name as supplier_name,
           COALESCE(NULLIF(a.user_name, ''), u.real_name) as user_name
    FROM assets a
    LEFT JOIN categories c ON a.category_id = c.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN locations l ON a.location_id = l.id
    LEFT JOIN suppliers s ON a.supplier_id = s.id
    LEFT JOIN users u ON a.user_id = u.id
    WHERE a.id = ?
  `).get(req.params.id);
  if (!asset) return res.status(404).json({ error: '资产不存在' });
  res.json(asset);
});

router.post('/', auth, (req, res) => {
  const {
    asset_code, card_code, name, specification, category_id, department_id,
    user_id, user_name, supplier_id, location_id, purchase_date, book_date, status, unit,
    book_quantity, actual_quantity, remark, photo, original_value, net_value
  } = req.body;
  const finalCode = asset_code || nanoid(10).toUpperCase();
  const info = db.prepare(`
    INSERT INTO assets (asset_code, card_code, name, specification, category_id, department_id,
      user_id, user_name, supplier_id, location_id, purchase_date, book_date, status, unit,
      book_quantity, actual_quantity, remark, photo, original_value, net_value)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    finalCode, card_code || '', name, specification || '', category_id || null,
    department_id || null, user_id || null, user_name || null, supplier_id || null, location_id || null,
    purchase_date || null, book_date || null, status || 'in_use', unit || '台',
    book_quantity || 1, actual_quantity || 1, remark || '', photo || '',
    original_value || 0, net_value || 0
  );
  res.json({ id: info.lastInsertRowid, asset_code: finalCode });
  logOperation(req.user.id, '新增资产', `asset:${info.lastInsertRowid}`, `资产编码：${finalCode}，名称：${name}`);
});

router.put('/:id', auth, (req, res) => {
  const fields = [];
  const values = [];
  const allowed = [
    'card_code', 'name', 'specification', 'category_id', 'department_id',
    'user_id', 'user_name', 'supplier_id', 'location_id', 'purchase_date', 'book_date',
    'status', 'unit', 'book_quantity', 'actual_quantity', 'remark', 'photo',
    'original_value', 'net_value'
  ];
  for (const key of allowed) {
    if (key in req.body) {
      fields.push(`${key} = ?`);
      values.push(req.body[key]);
    }
  }
  if (fields.length === 0) return res.json({ success: true });
  values.push(req.params.id);
  fields.push("updated_at = datetime('now','localtime')");
  db.prepare(`UPDATE assets SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  logOperation(req.user.id, '编辑资产', `asset:${req.params.id}`, `更新了资产信息`);
  res.json({ success: true });
});

router.delete('/:id', auth, (req, res) => {
  db.prepare('DELETE FROM assets WHERE id = ?').run(req.params.id);
  logOperation(req.user.id, '删除资产', `asset:${req.params.id}`, `删除了资产`);
  res.json({ success: true });
});

export default router;
