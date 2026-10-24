import { Router, Request, Response, NextFunction } from 'express';
import { ah } from '../asyncHandler.js';
import db from '../db.js';
import { auth, requireRole, requirePermission } from './auth.js';
import QRCode from 'qrcode';
import { nanoid } from 'nanoid';
import { logOperation } from '../logger.js';
import type { Asset } from '../shared/types/index.js';

const router = Router();

// ========== 查询资产列表 ==========/
router.get('/', auth, (req: Request, res: Response) => {
  const { keyword, category_id, department_id, status } = req.query;
  let page = parseInt(req.query.page as string, 10);
  let pageSize = parseInt(req.query.page_size as string, 10);
  
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = 20;
  if (pageSize > 1000) pageSize = 1000;
  
  const conditions: string[] = ['a.deleted_at IS NULL'];
  const params: any[] = [];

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

  const where = 'WHERE ' + conditions.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) as c FROM assets a ${where}`).get(...params) as { c: number };

  const offset = (page - 1) * pageSize;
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
  `).all(...params, pageSize, offset) as Asset[];

  res.json({ total: total.c, list: assets });
});

// ========== 按编码查询 =========/
router.get('/by-code/:code', auth, (req: Request, res: Response) => {
  const asset = db.prepare(`
    SELECT a.*, c.name as category_name, d.name as department_name,
           l.name as location_name, s.name as supplier_name
    FROM assets a
    LEFT JOIN categories c ON a.category_id = c.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN locations l ON a.location_id = l.id
    LEFT JOIN suppliers s ON a.supplier_id = s.id
    WHERE (a.asset_code = ? OR a.card_code = ?) AND a.deleted_at IS NULL
  `).get(req.params.code, req.params.code) as Asset | undefined;
  
  if (!asset) return res.status(404).json({ error: '资产不存在' });
  res.json(asset);
});

// ========== 扫码入口 =========/
router.get('/code/:code', auth, requirePermission('assets:view'), (req: Request, res: Response) => {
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
    WHERE a.asset_code = ? AND a.deleted_at IS NULL
  `).get(req.params.code) as Asset | undefined;
  
  if (!asset) return res.status(404).json({ error: '资产不存在' });
  res.json(asset);
});

// ========== 二维码生成 =========/
router.get('/:id/qrcode', auth, ah(async (req: Request, res: Response) => {
  const asset = db.prepare('SELECT * FROM assets WHERE id = ? AND deleted_at IS NULL').get(req.params.id) as Asset | undefined;
  if (!asset) return res.status(404).json({ error: '资产不存在' });
  
  const url = `${req.protocol}://${req.get('host')}/asset/${asset.asset_code}`;
  const qr = await QRCode.toDataURL(url);
  res.json({ qr_code: qr, asset });
}));

// ========== 单条资产查询 ==========/
router.get('/:id', auth, (req: Request, res: Response) => {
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
    WHERE a.id = ? AND a.deleted_at IS NULL
  `).get(req.params.id) as Asset | undefined;
  
  if (!asset) return res.status(404).json({ error: '资产不存在' });
  res.json(asset);
});

// ========== 新增资产 ===========/
router.post('/', auth, requirePermission('assets:create'), (req: Request, res: Response) => {
  const {
    asset_code, card_code, name, specification, category_id, department_id,
    user_id, user_name, supplier_id, location_id, purchase_date, book_date, status, unit,
    book_quantity, actual_quantity, remark, photo, original_value, net_value
  } = req.body;
  
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: '资产名称不能为空' });
  }
  
  const bookQty = book_quantity === undefined ? 1 : Number(book_quantity);
  const actualQty = actual_quantity === undefined ? 1 : Number(actual_quantity);
  
  if (!Number.isFinite(bookQty) || bookQty < 0 || !Number.isInteger(bookQty)) {
    return res.status(400).json({ error: '账存数必须为非负整数' });
  }
  if (!Number.isFinite(actualQty) || actualQty < 0 || !Number.isInteger(actualQty)) {
    return res.status(400).json({ error: '盘点数必须为非负整数' });
  }
  
  const finalCode = asset_code || nanoid(10).toUpperCase();
  
  if (asset_code) {
    const exists = db.prepare('SELECT id, deleted_at FROM assets WHERE asset_code = ?').get(asset_code) as { id: number, deleted_at: number | null } | undefined;
    if (exists) {
      if (!exists.deleted_at) return res.status(400).json({ error: '资产编码已存在' });
      db.prepare('DELETE FROM assets WHERE id = ?').run(exists.id);
      logOperation(req.user?.id as number, '回收编码', `asset:${exists.id}`, `软删除资产的原编码 ${asset_code} 被新资产复用，已清理旧记录`);
    }
  }
  
  const info = db.prepare(`
    INSERT INTO assets (asset_code, card_code, name, specification, category_id, department_id,
      user_id, user_name, supplier_id, location_id, purchase_date, book_date, status, unit,
      book_quantity, actual_quantity, remark, photo, original_value, net_value)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    finalCode, card_code || '', name, specification || '', category_id || null,
    department_id || null, user_id || null, user_name || null, supplier_id || null, location_id || null,
    purchase_date || null, book_date || null, status || 'in_use', unit || '台',
    bookQty, actualQty, remark || '', photo || '',
    original_value || 0, net_value || 0
  );
  
  res.json({ id: info.lastInsertRowid, asset_code: finalCode });
  logOperation(req.user?.id as number, '新增资产', `asset:${info.lastInsertRowid}`, `资产编码：${finalCode}，名称：${name}`);
});

// ========== 更新资产 ============/
router.put('/:id', auth, requirePermission('assets:update'), (req: Request, res: Response) => {
  const fields: string[] = [];
  const values: any[] = [];
  const allowed = [
    'card_code', 'name', 'specification', 'category_id', 'department_id',
    'user_id', 'user_name', 'supplier_id', 'location_id', 'purchase_date', 'book_date',
    'status', 'unit', 'book_quantity', 'actual_quantity', 'remark', 'photo',
    'original_value', 'net_value'
  ];
  
  for (const qtyKey of ['book_quantity', 'actual_quantity']) {
    if (qtyKey in req.body) {
      const v = Number(req.body[qtyKey]);
      if (!Number.isFinite(v) || v < 0 || !Number.isInteger(v)) {
        return res.status(400).json({ error: '数量必须为非负整数' });
      }
    }
  }
  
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
  
  logOperation(req.user?.id as number, '编辑资产', `asset:${req.params.id}`, `更新了资产信息`);
  res.json({ success: true });
});

// ========== 删除资产 =============/
router.delete('/:id', auth, requirePermission('assets:delete'), (req: Request, res: Response) => {
  const info = db.prepare("UPDATE assets SET deleted_at = datetime('now','localtime') WHERE id = ? AND deleted_at IS NULL").run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: '资产不存在或已删除' });
  
  logOperation(req.user?.id as number, '删除资产', `asset:${req.params.id}`, `软删除资产`);
  res.json({ success: true });
});

export default router;
