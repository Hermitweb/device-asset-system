import { Router } from 'express';
import { auth } from './auth.js';
import { getCurrentDb, getConfig } from '../dbManager.js';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = Router();

router.get('/system', auth, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '仅管理员可查看系统监控' });
  }
  
  try {
    const cpuUsage = os.loadavg();
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const memoryUsage = ((totalMemory - freeMemory) / totalMemory * 100).toFixed(2);
    
    const dbPath = path.join(__dirname, '../../data/asset.db');
    let dbSize = 0;
    try {
      if (fs.existsSync(dbPath)) {
        dbSize = fs.statSync(dbPath).size;
      }
    } catch {}
    
    const diskUsage = [];
    try {
      const drives = process.platform === 'win32' 
        ? ['C:', 'D:'] 
        : ['/'];
      
      for (const drive of drives) {
        try {
          const stat = os.platform();
          diskUsage.push({ drive: drive, note: '检查磁盘空间请使用系统命令' });
        } catch {}
      }
    } catch {}
    
    res.json({
      cpu: {
        load_1min: cpuUsage[0].toFixed(2),
        load_5min: cpuUsage[1].toFixed(2),
        load_15min: cpuUsage[2].toFixed(2),
        cores: os.cpus().length
      },
      memory: {
        total: Math.round(totalMemory / 1024 / 1024 / 1024) + 'GB',
        free: Math.round(freeMemory / 1024 / 1024 / 1024) + 'GB',
        usage_percent: memoryUsage
      },
      database: {
        path: dbPath,
        size: (dbSize / 1024 / 1024).toFixed(2) + 'MB',
        type: getConfig().type
      },
      uptime: {
        system: Math.round(os.uptime() / 3600) + '小时',
        process: Math.round(process.uptime() / 60) + '分钟'
      },
      hostname: os.hostname(),
      platform: `${os.platform()} ${os.arch()}`
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/database-stats', auth, (req, res) => {
  const d = getCurrentDb();
  
  try {
    const tables = ['users', 'assets', 'categories', 'departments', 'suppliers', 'locations', 
                    'asset_transfers', 'asset_repairs', 'asset_scraps', 'inventory_tasks', 'operation_logs'];
    const stats = [];
    
    for (const table of tables) {
      try {
        const count = d.prepare(`SELECT COUNT(*) as c FROM ${table}`).get()?.c || 0;
        stats.push({ table, count });
      } catch {
        stats.push({ table, count: 0 });
      }
    }
    
    res.json({ tables: stats });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/logs', auth, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '仅管理员可查看系统日志' });
  }
  
  const { type = 'error', days = 7, hideNoise = '1' } = req.query;
  const logDir = path.join(__dirname, '../../logs');
  const noisePatterns = hideNoise === '1'
    ? ['接口不存在', 'Status: 404', 'ERR!']
    : [];
  
  try {
    const files = [];
    if (fs.existsSync(logDir)) {
      const today = new Date();
      for (let i = 0; i < parseInt(days); i++) {
        const date = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
        const dateStr = date.toISOString().split('T')[0];
        const logFile = path.join(logDir, `${type}-${dateStr}.log`);
        if (fs.existsSync(logFile)) {
          const content = fs.readFileSync(logFile, 'utf8');
          let allLines = content.trim().split('\n').filter(Boolean);
          let filtered = allLines;
          if (noisePatterns.length > 0) {
            filtered = allLines.filter(line => !noisePatterns.some(p => line.includes(p)));
          }
          const previewLines = filtered.length > 0 
            ? filtered.slice(-10) 
            : allLines.slice(-5).filter(l => !noisePatterns.some(p => l.includes(p)));
          const displayContent = previewLines.join('\n');
          const remainingLines = allLines.length - filtered.length;
          files.push({
            date: dateStr,
            lines: filtered.length || allLines.length,
            totalLines: allLines.length,
            filteredCount: allLines.length - filtered.length,
            size: (fs.statSync(logFile).size / 1024).toFixed(2) + 'KB',
            preview: displayContent || '（无有效日志）',
            isNoiseOnly: filtered.length === 0 && allLines.length > 0
          });
        }
      }
    }
    
    const validFiles = files.filter(f => !f.isNoiseOnly);
    res.json({ logs: validFiles, totalFiles: validFiles.length, totalDays: parseInt(days) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/config', auth, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '仅管理员可查看配置' });
  }
  
  try {
    const config = getConfig();
    const envInfo = {
      node_version: process.version,
      environment: process.env.NODE_ENV || 'development',
      port: process.env.PORT || 3000,
      database_type: config.type,
      cors_origins: process.env.CORS_ORIGINS || '*',
      api_rate_limit: process.env.API_RATE_LIMIT || '300',
      bcrypt_rounds: process.env.BCRYPT_ROUNDS || '12'
    };
    
    res.json(envInfo);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/clear-logs', auth, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '仅管理员可清空日志' });
  }
  
  const logDir = path.join(__dirname, '../../logs');
  try {
    if (!fs.existsSync(logDir)) {
      return res.json({ success: true, cleared: 0 });
    }
    let count = 0;
    const files = fs.readdirSync(logDir);
    for (const file of files) {
      if (file.endsWith('.log')) {
        try {
          fs.unlinkSync(path.join(logDir, file));
          count++;
        } catch {}
      }
    }
    res.json({ success: true, cleared: count });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// P3-2 安全审计日志查询（仅管理员）
router.get('/security-logs', auth, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '仅管理员可查看安全审计日志' });
  }
  const { event_type, start_date, end_date, page = 1, page_size = 50 } = req.query;
  const d = getCurrentDb();
  const conditions = [];
  const params = [];
  if (event_type) { conditions.push('event_type = ?'); params.push(event_type); }
  if (start_date) { conditions.push('created_at >= ?'); params.push(start_date); }
  if (end_date) { conditions.push('created_at <= ?'); params.push(end_date + ' 23:59:59'); }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = d.prepare('SELECT COUNT(*) as c FROM security_logs ' + where).get(...params).c;
  const limit = Math.min(Math.max(parseInt(page_size) || 50, 1), 500);
  const offset = (Math.max(parseInt(page) || 1, 1) - 1) * limit;
  const list = d.prepare('SELECT * FROM security_logs ' + where + ' ORDER BY id DESC LIMIT ? OFFSET ?').all(...params, limit, offset);
  const stats = d.prepare('SELECT event_type, COUNT(*) as count FROM security_logs GROUP BY event_type').all();
  res.json({ total, list, page: Number(page), page_size: limit, stats });
});

export default router;