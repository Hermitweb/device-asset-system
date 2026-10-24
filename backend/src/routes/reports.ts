import { Router, Request, Response } from 'express';
import db from '../db.js';
import { auth, requirePermission } from './auth.js';
import ExcelJS from 'exceljs';

const router = Router();

// ========== 导出资产报表 ============/
router.get('/assets/export', auth, requirePermission('assets:export'), async (req: Request, res: Response) => {
  try {
    const assets = db.prepare(`
      SELECT a.*, c.name as category_name, d.name as department_name
      FROM assets a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN departments d ON a.department_id = d.id
      WHERE a.deleted_at IS NULL
    `).all();
    
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('资产报表');
    
    worksheet.columns = [
      { header: '资产编码', key: 'asset_code', width: 20 },
      { header: '资产名称', key: 'name', width: 30 },
      { header: '类别', key: 'category_name', width: 15 },
      { header: '部门', key: 'department_name', width: 20 },
      { header: '状态', key: 'status', width: 10 },
      { header: '购入日期', key: 'purchase_date', width: 15 },
      { header: '价格', key: 'price', width: 15 }
    ];
    
    assets.forEach(asset => {
      worksheet.addRow({
        asset_code: asset.asset_code,
        name: asset.name,
        category_name: asset.category_name,
        department_name: asset.department_name,
        status: asset.status,
        purchase_date: asset.purchase_date,
        price: asset.price
      });
    });
    
    const buffer = await workbook.xlsx.writeBuffer();
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=资产报表.xlsx');
    res.send(Buffer.from(buffer));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
