import db from './db.js';

export function logOperation(userId, action, target, detail) {
  try {
    db.prepare(`INSERT INTO operation_logs (user_id, action, target, detail) VALUES (?, ?, ?, ?)`)
      .run(userId || null, action || '', target || '', detail || '');
  } catch (e) {
    console.error('Log error:', e.message);
  }
}
