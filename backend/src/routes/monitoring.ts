import { Router, Request, Response } from 'express';
import db from '../db.js';
import { auth } from './auth.js';

const router = Router();

// ========== 系统监控信息 ============/
router.get('/health', auth, (req: Request, res: Response) => {
  try {
    const totalAssets = db.prepare('SELECT COUNT(*) as c FROM assets WHERE deleted_at IS NULL').get();
    const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users WHERE deleted_at IS NULL').get();
    const totalDepartments = db.prepare('SELECT COUNT(*) as c FROM departments').get();
    
    const version = process.env.npm_package_version || '1.2.0';
    
    res.json({
      status: 'ok',
      timestamp: Date.now(),
      uptime: process.uptime(),
      version,
      database: 'SQLite',
      metrics: {
        totalAssets: totalAssets.c,
        totalUsers: totalUsers.c,
        totalDepartments: totalDepartments.c
      }
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
