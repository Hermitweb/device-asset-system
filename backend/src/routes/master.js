import { Router } from 'express';
import db from '../db.js';
import { auth, hashPassword } from './auth.js';

const router = Router();

router.get('/categories', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY id').all());
});

router.post('/categories', auth, (req, res) => {
  const { name, code, depreciation_rate, useful_life } = req.body;
  const info = db.prepare('INSERT INTO categories (name, code, depreciation_rate, useful_life) VALUES (?, ?, ?, ?)')
    .run(name, code || '', depreciation_rate || 0, useful_life || 0);
  res.json({ id: info.lastInsertRowid });
});

router.put('/categories/:id', auth, (req, res) => {
  const { name, code, depreciation_rate, useful_life } = req.body;
  db.prepare('UPDATE categories SET name=?, code=?, depreciation_rate=?, useful_life=? WHERE id=?')
    .run(name, code, depreciation_rate, useful_life, req.params.id);
  res.json({ success: true });
});

router.delete('/categories/:id', auth, (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.get('/suppliers', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM suppliers ORDER BY id').all());
});

router.post('/suppliers', auth, (req, res) => {
  const { name, contact, phone, address } = req.body;
  const info = db.prepare('INSERT INTO suppliers (name, contact, phone, address) VALUES (?, ?, ?, ?)')
    .run(name, contact || '', phone || '', address || '');
  res.json({ id: info.lastInsertRowid });
});

router.put('/suppliers/:id', auth, (req, res) => {
  const { name, contact, phone, address } = req.body;
  db.prepare('UPDATE suppliers SET name=?, contact=?, phone=?, address=? WHERE id=?')
    .run(name, contact, phone, address, req.params.id);
  res.json({ success: true });
});

router.delete('/suppliers/:id', auth, (req, res) => {
  db.prepare('DELETE FROM suppliers WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.get('/locations', auth, (req, res) => {
  res.json(db.prepare('SELECT * FROM locations ORDER BY id').all());
});

router.post('/locations', auth, (req, res) => {
  const { name, description } = req.body;
  const info = db.prepare('INSERT INTO locations (name, description) VALUES (?, ?)').run(name, description || '');
  res.json({ id: info.lastInsertRowid });
});

router.put('/locations/:id', auth, (req, res) => {
  const { name, description } = req.body;
  db.prepare('UPDATE locations SET name=?, description=? WHERE id=?').run(name, description, req.params.id);
  res.json({ success: true });
});

router.delete('/locations/:id', auth, (req, res) => {
  db.prepare('DELETE FROM locations WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.get('/users', auth, (req, res) => {
  const users = db.prepare('SELECT id, username, real_name, role, phone, department_id, created_at FROM users').all();
  res.json(users);
});

router.post('/users', auth, async (req, res) => {
  const { username, password, real_name, role, phone, department_id } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: '用户名和密码不能为空' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: '密码长度不能少于 6 位' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(400).json({ error: '用户名已存在' });
  }
  const hashedPassword = await hashPassword(password);
  const info = db.prepare('INSERT INTO users (username, password, real_name, role, phone, department_id) VALUES (?, ?, ?, ?, ?, ?)')
    .run(username, hashedPassword, real_name, role || 'user', phone || '', department_id || null);
  res.json({ id: info.lastInsertRowid });
});

router.put('/users/:id', auth, async (req, res) => {
  const { real_name, role, phone, department_id, password } = req.body;
  if (password && password.length >= 6) {
    const hashedPassword = await hashPassword(password);
    db.prepare('UPDATE users SET real_name=?, role=?, phone=?, department_id=?, password=? WHERE id=?')
      .run(real_name, role, phone, department_id, hashedPassword, req.params.id);
  } else {
    db.prepare('UPDATE users SET real_name=?, role=?, phone=?, department_id=? WHERE id=?')
      .run(real_name, role, phone, department_id, req.params.id);
  }
  res.json({ success: true });
});

router.delete('/users/:id', auth, (req, res) => {
  if (parseInt(req.params.id) === req.user.id) {
    return res.status(400).json({ error: '不能删除自己的账号' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
