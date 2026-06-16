import { Router } from 'express';
import { auth } from './auth.js';
import { getCurrentDb } from '../dbManager.js';

const router = Router();

router.get('/status-distribution', auth, (req, res) => {
  const d = getCurrentDb();
  try {
    const result = d.prepare(`
      SELECT status, COUNT(*) as count 
      FROM assets 
      GROUP BY status
    `).all();
    
    res.json(result);
  } catch (e) {
    res.json([]);
  }
});

router.get('/category-distribution', auth, (req, res) => {
  const d = getCurrentDb();
  try {
    const result = d.prepare(`
      SELECT c.name as category, COUNT(a.id) as count
      FROM categories c
      LEFT JOIN assets a ON c.id = a.category_id
      GROUP BY c.id, c.name
      ORDER BY count DESC
    `).all();
    
    res.json(result);
  } catch (e) {
    res.json([]);
  }
});

router.get('/department-distribution', auth, (req, res) => {
  const d = getCurrentDb();
  try {
    const result = d.prepare(`
      SELECT d.name as department, COUNT(a.id) as count
      FROM departments d
      LEFT JOIN assets a ON d.id = a.department_id
      GROUP BY d.id, d.name
      ORDER BY count DESC
    `).all();
    
    res.json(result);
  } catch (e) {
    res.json([]);
  }
});

router.get('/value-analysis', auth, (req, res) => {
  const d = getCurrentDb();
  try {
    const byCategory = d.prepare(`
      SELECT c.name as category, 
             SUM(a.original_value) as original_value,
             SUM(a.net_value) as net_value,
             SUM(a.original_value - a.net_value) as depreciation
      FROM categories c
      JOIN assets a ON c.id = a.category_id
      GROUP BY c.id, c.name
      ORDER BY original_value DESC
    `).all();
    
    const byStatus = d.prepare(`
      SELECT status,
             SUM(original_value) as original_value,
             SUM(net_value) as net_value
      FROM assets
      GROUP BY status
    `).all();
    
    res.json({ by_category: byCategory, by_status: byStatus });
  } catch (e) {
    res.json({ by_category: [], by_status: [] });
  }
});

router.get('/trend', auth, (req, res) => {
  const d = getCurrentDb();
  const { months = 12 } = req.query;
  
  try {
    const result = [];
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - parseInt(months) + 1, 1);
    
    for (let i = 0; i < parseInt(months); i++) {
      const date = new Date(startDate.getFullYear(), startDate.getMonth() + i, 1);
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      
      let count = 0;
      try {
        count = d.prepare(`
          SELECT COUNT(*) as c FROM assets 
          WHERE strftime('%Y-%m', created_at) = ?
        `).get(monthStr)?.c || 0;
      } catch {}
      
      result.push({ month: monthStr, count });
    }
    
    res.json(result);
  } catch (e) {
    res.json([]);
  }
});

router.get('/custom', auth, (req, res) => {
  const d = getCurrentDb();
  const { type, group_by, status, category_id, department_id, start_date, end_date } = req.query;
  
  try {
    let conditions = [];
    let params = [];
    
    if (status) {
      conditions.push('a.status = ?');
      params.push(status);
    }
    if (category_id) {
      conditions.push('a.category_id = ?');
      params.push(category_id);
    }
    if (department_id) {
      conditions.push('a.department_id = ?');
      params.push(department_id);
    }
    if (start_date) {
      conditions.push('a.created_at >= ?');
      params.push(start_date);
    }
    if (end_date) {
      conditions.push('a.created_at <= ?');
      params.push(end_date);
    }
    
    const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    
    let groupByClause = '';
    if (group_by === 'status') {
      groupByClause = 'GROUP BY a.status';
    } else if (group_by === 'category') {
      groupByClause = 'GROUP BY a.category_id';
    } else if (group_by === 'department') {
      groupByClause = 'GROUP BY a.department_id';
    }
    
    const sql = `
      SELECT ${group_by === 'status' ? 'a.status' : group_by === 'category' ? 'c.name as group_name' : group_by === 'department' ? 'd.name as group_name' : 'a.status'} as group_name,
             COUNT(*) as count,
             SUM(a.original_value) as total_value
      FROM assets a
      LEFT JOIN categories c ON a.category_id = c.id
      LEFT JOIN departments d ON a.department_id = d.id
      ${where}
      ${groupByClause}
    `;
    
    const result = d.prepare(sql).all(...params);
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

export default router;