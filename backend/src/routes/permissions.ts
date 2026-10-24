import { Router, Request, Response } from 'express';
import db from '../db.js';
import { auth, requireRole } from './auth.js';
import { ALL_PERMISSIONS } from '../rbac.js';

const router = Router();

router.get('/', auth, requireRole('admin'), (req: Request, res: Response) => {
  const roles = [
    ...ALL_PERMISSIONS.map(g => ({
      id: g.group.toLowerCase().replace(/\s/g, '-'),
      name: g.group,
      permissions: g.items.map(i => i.key)
    }))
  ];
  res.json(roles);
});

export default router;
