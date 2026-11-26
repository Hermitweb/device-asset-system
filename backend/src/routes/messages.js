import { Router } from 'express';
import { auth, requireRole } from './auth.js';
import { getCurrentDb } from '../dbManager.js';

const router = Router();

router.get('/', auth, (req, res) => {
  const d = getCurrentDb();
  const { type, read = false } = req.query;
  
  try {
    let query = 'SELECT * FROM notifications';
    const conditions = [];
    const params = [];
    
    if (type) {
      conditions.push('type = ?');
      params.push(type);
    }
    if (read !== undefined) {
      conditions.push('is_read = ?');
      params.push(read === 'true' ? 1 : 0);
    }
    
    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    query += ' ORDER BY created_at DESC LIMIT 100';
    
    const notifications = d.prepare(query).all(...params);
    res.json({ total: notifications.length, list: notifications });
  } catch (e) {
    res.json({ total: 0, list: [] });
  }
});

router.get('/notifications', auth, (req, res) => {
  const d = getCurrentDb();
  const { type, read } = req.query;
  
  try {
    let query = 'SELECT * FROM notifications';
    const conditions = [];
    const params = [];
    
    if (type) {
      conditions.push('type = ?');
      params.push(type);
    }
    if (read !== undefined) {
      conditions.push('is_read = ?');
      params.push(read === 'true' ? 1 : 0);
    }
    
    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }
    query += ' ORDER BY created_at DESC LIMIT 100';
    
    const list = d.prepare(query).all(...params);
    res.json({ total: list.length, list });
  } catch (e) {
    res.json({ total: 0, list: [] });
  }
});

router.get('/unread-count', auth, (req, res) => {
  const d = getCurrentDb();
  
  try {
    const count = d.prepare("SELECT COUNT(*) as c FROM notifications WHERE is_read = 0").get()?.c || 0;
    res.json({ count });
  } catch (e) {
    res.json({ count: 0 });
  }
});

router.put('/:id/read', auth, (req, res) => {
  const d = getCurrentDb();
  
  try {
    d.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// 切换已读状态：管理员可使消息恢复未读，便于重新处理/提醒
router.put('/:id/unread', auth, requireRole('admin'), (req, res) => {
  const d = getCurrentDb();
  try {
    d.prepare('UPDATE notifications SET is_read = 0 WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.put('/read-all', auth, (req, res) => {
  const d = getCurrentDb();
  
  try {
    d.prepare('UPDATE notifications SET is_read = 1').run();
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// 通知为全局广播数据，删除影响所有用户：仅管理员可执行
router.delete('/:id', auth, requireRole('admin'), (req, res) => {
  const d = getCurrentDb();

  try {
    d.prepare('DELETE FROM notifications WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/create', auth, (req, res) => {
  const d = getCurrentDb();
  const { type, title, content, related_id } = req.body;
  
  if (!type || !title) {
    return res.status(400).json({ error: '类型和标题不能为空' });
  }
  
  try {
    const info = d.prepare(`
      INSERT INTO notifications (type, title, content, related_id, is_read, created_at)
      VALUES (?, ?, ?, ?, 0, datetime('now', 'localtime'))
    `).run(type, title, content || '', related_id || null);
    
    res.json({ id: info.lastInsertRowid });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

export default router;