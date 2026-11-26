import { Router } from 'express';
import db from '../db.js';
import { auth, requirePermission } from './auth.js';
import { ah } from '../asyncHandler.js';
import ExcelJS from 'exceljs';
import { logOperation } from '../logger.js';

const router = Router();

router.post('/import', auth, requirePermission('assets:import'), (req, res) => {
  try {
    const data = req.body.data;
    if (!Array.isArray(data)) {
      return res.status(400).json({ error: '数据格式错误' });
    }
    if (data.length > 5000) {
      return res.status(400).json({ error: '单次导入最多 5000 条' });
    }

    // 导入模式：insert=仅新增（已存在编码跳过）；update=已存在编码按行更新；overwrite=已存在编码先删除再插入
    // 兼容前端旧取值：upsert 视同 update，replace 视同 overwrite
    const rawMode = String(req.body.mode || 'insert');
    const MODE_ALIASES = { upsert: 'update', replace: 'overwrite' };
    const mode = MODE_ALIASES[rawMode] || rawMode;
    if (!['insert', 'update', 'overwrite'].includes(mode)) {
      return res.status(400).json({ error: '无效的导入模式' });
    }

    const categoriesMap = {};
    const deptMap = {};
    const locMap = {};
    const supplierMap = {};

    const getOrCreate = (table, map, key, createSql) => {
      if (map[key]) return map[key];
      const existing = db.prepare(`SELECT * FROM ${table} WHERE name = ?`).get(key);
      if (existing) {
        map[key] = existing.id;
        return existing.id;
      }
      const info = db.prepare(createSql).run(key);
      map[key] = info.lastInsertRowid;
      return info.lastInsertRowid;
    };

    const insertAsset = db.prepare(`
      INSERT OR IGNORE INTO assets
      (asset_code, card_code, name, specification, category_id, department_id,
       supplier_id, location_id, purchase_date, book_date, status, unit,
       book_quantity, actual_quantity, remark, original_value, net_value)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // update 模式：仅覆盖可导入字段，保留原 id / created_at
    const updateAsset = db.prepare(`
      UPDATE assets SET
        card_code=?, name=?, specification=?, category_id=?, department_id=?,
        supplier_id=?, location_id=?, purchase_date=?, book_date=?, status=?, unit=?,
        book_quantity=?, actual_quantity=?, remark=?, original_value=?, net_value=?,
        updated_at=datetime('now','localtime')
      WHERE asset_code=? AND deleted_at IS NULL
    `);

    // overwrite 模式：按资产编码删除后重新插入（与 insert 共用同一条 INSERT 语句）
    const deleteAssetByCode = db.prepare('DELETE FROM assets WHERE asset_code = ?');

    const existingCodes = new Set(
      db.prepare('SELECT asset_code FROM assets').all().map((r) => r.asset_code)
    );
    const seenCodes = new Set();
    let skipped = 0;
    let inserted = 0;
    let updated = 0;

    const importAll = db.transaction((rows) => {
      for (const row of rows) {
        if (!row || !row['资产名称']) continue;

        const categoryName = row['资产类别'] ?? row['类别'];
        const deptName = row['使用部门'] ?? row['部门'];
        const supplierName = row['供应商'];
        const locationName = row['地点'] ?? row['存放地点'];

        let categoryId = null;
        if (categoryName) {
          const existing = db.prepare('SELECT id FROM categories WHERE name = ?').get(categoryName);
          if (existing) categoryId = existing.id;
        }
        if (!categoryId && categoryName) {
          const info = db.prepare('INSERT INTO categories (name) VALUES (?)').run(categoryName);
          categoryId = info.lastInsertRowid;
        }

        let deptId = null;
        if (deptName) {
          const existing = db.prepare('SELECT id FROM departments WHERE name = ?').get(deptName);
          if (existing) deptId = existing.id;
        }
        if (!deptId && deptName) {
          const info = db.prepare('INSERT INTO departments (name) VALUES (?)').run(deptName);
          deptId = info.lastInsertRowid;
        }

        let supplierId = null;
        if (supplierName && supplierName !== '无' && supplierName !== '/') {
          const existing = db.prepare('SELECT id FROM suppliers WHERE name = ?').get(supplierName);
          if (existing) supplierId = existing.id;
          else {
            const info = db.prepare('INSERT INTO suppliers (name) VALUES (?)').run(supplierName);
            supplierId = info.lastInsertRowid;
          }
        }

        let locationId = null;
        if (locationName) {
          const existing = db.prepare('SELECT id FROM locations WHERE name = ?').get(locationName);
          if (existing) locationId = existing.id;
          else {
            const info = db.prepare('INSERT INTO locations (name) VALUES (?)').run(locationName);
            locationId = info.lastInsertRowid;
          }
        }

        const assetCode = String(row['资产编码'] || '');
        const cardCode = String(row['卡片编码'] || '');
        const name = row['资产名称'] || '';
        const spec = row['规格型号'] || '';
        const purchaseDate = row['开始使用日期'] || row['购置日期'] || null;
        const bookDate = row['入账日期'] || null;
        const rawStatus = row['资产状态'] || row['状态'] || 'in_use';
        const statusMap = {
          '正常使用': 'in_use', '未使用': 'idle', '闲置': 'idle',
          '维修中': 'repair', '已报废': 'scrapped', '已调拨': 'transferred'
        };
        const status = statusMap[rawStatus] || rawStatus;
        const unit = row['计量\n单位'] || row['计量单位'] || '台';

        const bookQtyRaw = Number(row['账存数'] ?? row['数量']);
        const actualQtyRaw = Number(row['盘点数'] ?? row['数量']);
        const bookQty = Number.isFinite(bookQtyRaw) && bookQtyRaw >= 0 ? Math.floor(bookQtyRaw) : 1;
        const actualQty = Number.isFinite(actualQtyRaw) && actualQtyRaw >= 0 ? Math.floor(actualQtyRaw) : bookQty;
        const remark = row['备注'] || '';
        const originalValue = Number(row['原值']) || Number(row['金额']) || 0;
        const netValue = Number(row['净值']) || originalValue;

        if (!assetCode) { skipped++; continue; }
        // 同批次内重复编码一律跳过，避免 update/overwrite 被后续重复行二次覆盖
        if (seenCodes.has(assetCode)) { skipped++; continue; }
        seenCodes.add(assetCode);

        const values = [
          cardCode, name, spec, categoryId, deptId,
          supplierId, locationId, purchaseDate, bookDate, status, unit,
          bookQty, actualQty, remark, originalValue, netValue
        ];

        if (existingCodes.has(assetCode)) {
          if (mode === 'insert') { skipped++; continue; }
          if (mode === 'update') {
            updateAsset.run(...values, assetCode);
            updated++;
            continue;
          }
          // overwrite：先删除再插入
          deleteAssetByCode.run(assetCode);
        }

        insertAsset.run(assetCode, ...values);
        inserted++;
      }
    });

    importAll(data);

    logOperation(req.user.id, '数据导入', 'data:import',
      JSON.stringify({ imported: inserted, updated, skipped, mode }));

    res.json({ success: true, imported: inserted, updated, skipped, mode });
  } catch (error) {
    console.error('Import error:', error);
    res.status(500).json({ error: '导入失败: ' + error.message });
  }
});

router.get('/import-history', auth, (req, res) => {
  try {
    const rows = db.prepare(
      "SELECT id, detail, created_at FROM operation_logs WHERE action = '数据导入' ORDER BY id DESC LIMIT 20"
    ).all();
    const list = rows.map((r) => {
      let d = {};
      try { d = JSON.parse(r.detail || '{}'); } catch {}
      return {
        id: r.id,
        status: 'success',
        count: (d.imported || 0) + (d.updated || 0),
        skipped: d.skipped || 0,
        mode: d.mode || '',
        time: r.created_at
      };
    });
    res.json({ list });
  } catch (e) {
    res.json({ list: [] });
  }
});

router.get('/template', auth, ah(async (req, res) => {
  const headers = [
    '资产编码', '卡片编码', '资产名称', '规格型号', '资产类别',
    '使用部门', '供应商', '开始使用日期', '入账日期', '资产状态',
    '计量单位', '账存数', '盘点数', '备注', '地点', '原值', '净值'
  ];
  const sample = {
    '资产编码': '1001',
    '卡片编码': 'ZCLB001',
    '资产名称': '示例资产',
    '规格型号': '型号A',
    '资产类别': '电子设备',
    '使用部门': '人力资源部',
    '供应商': '示例供应商',
    '开始使用日期': '2025-01-01',
    '入账日期': '2025-01-15',
    '资产状态': '正常使用',
    '计量单位': '台',
    '账存数': 1,
    '盘点数': 1,
    '备注': '',
    '地点': '1楼展厅',
    '原值': 1000,
    '净值': 900
  };
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('资产模板');
  ws.columns = headers.map((h) => ({ header: h, key: h, width: 16 }));
  ws.addRow(sample);
  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="asset_import_template.xlsx"');
  res.send(buffer);
}));

const AVAILABLE_FIELDS = [
  { key: 'asset_code', label: '资产编码', width: 12 },
  { key: 'card_code', label: '卡片编码', width: 12 },
  { key: 'name', label: '资产名称', width: 20 },
  { key: 'specification', label: '规格型号', width: 15 },
  { key: 'category', label: '资产类别', width: 12 },
  { key: 'department', label: '使用部门', width: 12 },
  { key: 'supplier', label: '供应商', width: 15 },
  { key: 'purchase_date', label: '购置日期', width: 12 },
  { key: 'book_date', label: '入账日期', width: 12 },
  { key: 'status', label: '资产状态', width: 10 },
  { key: 'unit', label: '计量单位', width: 8 },
  { key: 'book_quantity', label: '账存数', width: 8 },
  { key: 'actual_quantity', label: '盘点数', width: 8 },
  { key: 'remark', label: '备注', width: 20 },
  { key: 'location', label: '存放地点', width: 15 },
  { key: 'original_value', label: '原值(元)', width: 12 },
  { key: 'net_value', label: '净值(元)', width: 12 }
];

router.get('/fields', auth, (req, res) => {
  res.json(AVAILABLE_FIELDS);
});

router.get('/export', auth, requirePermission('assets:export'), ah(async (req, res) => {
  const { keyword, category_id, department_id, status, fields } = req.query;
  const conditions = [];
  const params = [];

  if (keyword) {
    conditions.push('(a.name LIKE ? OR a.asset_code LIKE ?)');
    params.push(`%${keyword}%`, `%${keyword}%`);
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

  const assets = db.prepare(`
    SELECT a.asset_code, a.card_code, a.name, a.specification,
           c.name as category, d.name as department, s.name as supplier,
           a.purchase_date, a.book_date, a.status, a.unit,
           a.book_quantity, a.actual_quantity, a.remark, l.name as location,
           a.original_value, a.net_value
    FROM assets a
    LEFT JOIN categories c ON a.category_id = c.id
    LEFT JOIN departments d ON a.department_id = d.id
    LEFT JOIN suppliers s ON a.supplier_id = s.id
    LEFT JOIN locations l ON a.location_id = l.id
    ${where}
    ORDER BY a.id
  `).all(...params);

  const statusMap = {
    'in_use': '正常使用',
    'idle': '闲置',
    'repair': '维修中',
    'scrapped': '已报废',
    'transferred': '已调拨'
  };

  const selectedFields = fields
    ? fields.split(',').filter(f => AVAILABLE_FIELDS.find(af => af.key === f))
    : AVAILABLE_FIELDS.map(f => f.key);

  const activeFields = AVAILABLE_FIELDS.filter(f => selectedFields.includes(f.key));

  const rowData = assets.map(a => {
    const row = {};
    activeFields.forEach(f => {
      let val = a[f.key];
      if (f.key === 'status') val = statusMap[val] || val;
      if (val === null || val === undefined) val = '';
      if (typeof val === 'number') val = val.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      // 防止 Excel 公式注入：以 = + - @ 开头的单元格加前缀单引号，使其作为文本处理
      if (typeof val === 'string' && /^[-=+@]/.test(val)) {
        val = "'" + val;
      }
      row[f.label] = val;
    });
    return row;
  });

  // ExcelJS：首行合并标题 + 表头行 + 数据行；保留公式注入防护（rowData 中已加前缀）
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('资产清单');
  ws.addRow(['资产清单']);
  ws.mergeCells(1, 1, 1, activeFields.length);
  ws.addRow(activeFields.map((f) => f.label));
  for (const r of rowData) {
    ws.addRow(activeFields.map((f) => r[f.label] ?? ''));
  }
  activeFields.forEach((f, i) => { ws.getColumn(i + 1).width = f.width; });

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());

  const now = new Date();
  const dateStr = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="assets_export_${dateStr}.xlsx"`);
  res.send(buffer);
}));

export default router;
