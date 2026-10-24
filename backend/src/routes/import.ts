import { Router, Request, Response } from 'express';
import db from '../db.js';
import { auth, requirePermission } from './auth.js';
import { logOperation } from '../logger.js';
import ExcelJS from 'exceljs';

const router = Router();

// ========== 批量导入资产 ============/
router.post('/assets/import', auth, requirePermission('assets:import'), async (req: Request, res: Response) => {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer);
    
    const worksheet = workbook.worksheets[0];
    let successCount = 0;
    let errorCount = 0;
    const errors: string[] = [];
    
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // Skip header
      
      const [code, name, category, department, purchaseDate, price] = row.values.slice(1);
      
      if (!name || !category || !department) {
        errors.push(`第${rowNumber}行：缺少必填字段`);
        errorCount++;
        return;
      }
      
      try {
        db.prepare(`INSERT INTO assets 
          (asset_code, name, category_id, department_id, purchase_date, price) 
          VALUES (?, ?, (SELECT id FROM categories WHERE code=? LIMIT 1), 
                  (SELECT id FROM departments WHERE name=? LIMIT 1), ?, ?)
        `).run(code || `AUTO-${Date.now()}-${rowNumber}`, name, category, department, purchaseDate || null, Number(price) || 0);
        
        successCount++;
      } catch (e) {
        errors.push(`第${rowNumber}行：${e.message}`);
        errorCount++;
      }
    });
    
    logOperation(req.user?.id as number, '批量导入资产', `assets:${successCount + errorCount}条`, `成功：${successCount}, 失败：${errorCount}`);
    
    res.json({ 
      success: true,
      total: worksheet.rowCount - 1,
      successCount,
      errorCount,
      errors: errors.slice(0, 10) // Limit errors
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

export default router;
