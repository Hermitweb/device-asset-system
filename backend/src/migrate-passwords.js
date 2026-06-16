import 'dotenv/config';
import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, '../data/asset.db');
const BACKUP_PATH = path.join(__dirname, '../data/asset.db.backup-' + Date.now());

console.log('========================================');
console.log('设备资产管理系统 - 密码哈希迁移工具');
console.log('========================================\n');

if (!fs.existsSync(DB_PATH)) {
  console.error(`错误: 数据库文件不存在 - ${DB_PATH}`);
  process.exit(1);
}

console.log('1. 备份数据库...');
fs.copyFileSync(DB_PATH, BACKUP_PATH);
console.log(`   备份已创建: ${BACKUP_PATH}`);

console.log('\n2. 连接数据库...');
const db = new Database(DB_PATH);

console.log('\n3. 检查用户密码状态...');
const users = db.prepare('SELECT id, username, password FROM users').all();
console.log(`   发现 ${users.length} 个用户`);

let needUpdate = 0;
let alreadyHashed = 0;
let errors = 0;

for (const user of users) {
  const isHashed = user.password && (user.password.startsWith('$2') || user.password.startsWith('$bcrypt'));
  
  if (isHashed) {
    alreadyHashed++;
    console.log(`   ✓ 用户 "${user.username}" (ID: ${user.id}) - 密码已哈希，跳过`);
  } else {
    try {
      const hashedPassword = bcrypt.hashSync(user.password, 10);
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashedPassword, user.id);
      needUpdate++;
      console.log(`   ✓ 用户 "${user.username}" (ID: ${user.id}) - 密码已哈希`);
    } catch (err) {
      errors++;
      console.error(`   ✗ 用户 "${user.username}" (ID: ${user.id}) - 哈希失败: ${err.message}`);
    }
  }
}

console.log(`\n4. 迁移完成！`);
console.log(`   已哈希: ${needUpdate} 个用户`);
console.log(`   原本已哈希: ${alreadyHashed} 个用户`);
console.log(`   错误: ${errors} 个用户`);

if (errors === 0) {
  console.log('\n✓ 所有密码已成功迁移为哈希格式！');
  console.log('  请使用原密码登录系统。');
} else {
  console.log('\n⚠ 部分用户密码迁移失败，请检查日志。');
}

console.log(`\n  数据库备份保留在: ${BACKUP_PATH}`);
console.log('  确认系统正常后可以删除备份文件。\n');

db.close();