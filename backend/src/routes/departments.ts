import { Router, Request, Response } from 'express';
import db from '../db.js';
import { auth, requirePermission } from './auth.js';

const router = Router();

router.get('/', auth, (req: Request, res: Response) => {
  const list = db.prepare('SELECT * FROM departments ORDER BY id').all();
  res.json(list);
});

router.post('/', auth, requirePermission('departments:manage'), (req: Request, res: Response) => {
  const { name, manager } = req.body;
  const info = db.prepare('INSERT INTO departments (name, manager) VALUES (?, ?)').run(name, manager || '');
  res.json({ id: info.lastInsertRowid });
});

router.put('/:id', auth, requirePermission('departments:manage'), (req: Request, res: Response) => {
  const { name, manager } = req.body;
  db.prepare('UPDATE departments SET name=?, manager=? WHERE id=?').run(name, manager, req.params.id);
  res.json({ success: true });
});

router.delete('/:id', auth, requirePermission('departments:manage'), (req: Request, res: Response) => {
  db.prepare('DELETE FROM departments WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
