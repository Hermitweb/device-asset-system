import { Router, Request, Response } from 'express';
import db from '../db.js';
import { auth, requireRole } from './auth.js';

const router = Router();

// ========== 系统设置 ============/
router.get('/', auth, requireRole('admin'), (req: Request, res: Response) => {
  const configs = db.prepare(`SELECT [key], value FROM system_configs`).all();
  const result: Record<string, any> = {};
  
  configs.forEach((cfg: any) => {
    try {
      result[cfg.key] = JSON.parse(cfg.value);
    } catch {
      result[cfg.key] = cfg.value;
    }
  });
  
  res.json(result);
});

router.put('/', auth, requireRole('admin'), (req: Request, res: Response) => {
  const updates = req.body;
  
  for (const [key, value] of Object.entries(updates)) {
    const sql = `INSERT INTO system_configs ([key], value, updated_at) 
                 VALUES (?, ?, datetime('now','localtime')) 
                 ON CONFLICT([key]) DO UPDATE SET value=excluded.value, updated_at=datetime('now','localtime')`;
    db.prepare(sql).run(key, JSON.stringify(value));
  }
  
  res.json({ success: true });
});

export default router;
