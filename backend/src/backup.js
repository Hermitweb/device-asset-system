// P1-3 定时备份：每日 02:00 备份 SQLite 数据库，保留最近 BACKUP_KEEP 份
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import { getConfig } from './configCenter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '../data');
const BACKUP_DIR = path.join(__dirname, '../backups');
const DB_FILE = path.join(DATA_DIR, 'asset.db');
// 保留份数在每次清理时读取运行配置（重启后生效），避免写死在模块加载期
const getKeep = () => getConfig('backup.keep');

function ensureDir() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

// 在线安全备份：SQLite backup API（支持 WAL，不长时间锁库）
export async function backupNow() {
  ensureDir();
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const target = path.join(BACKUP_DIR, `asset-${stamp}.db`);
  const src = new Database(DB_FILE);
  try {
    await src.backup(target);
  } finally {
    src.close();
  }
  const size = fs.existsSync(target) ? fs.statSync(target).size : 0;
  console.log(`[backup] 已备份: ${target} (${(size / 1024).toFixed(1)} KB)`);
  pruneOld();
  mirrorUploads();
  return target;
}

// 顺带镜像 uploads 附件目录（logo 等）到备份目录：恢复库文件时同步恢复附件
// 说明：为"最新状态镜像"而非多版本，随每次备份刷新
function mirrorUploads() {
  try {
    const uploadsDir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(uploadsDir)) return;
    const targetUploads = path.join(BACKUP_DIR, 'uploads');
    fs.rmSync(targetUploads, { recursive: true, force: true });
    fs.cpSync(uploadsDir, targetUploads, { recursive: true });
  } catch (e) {
    console.warn('[backup] uploads 镜像失败:', e.message);
  }
}

function pruneOld() {
  const files = fs.readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith('asset-') && f.endsWith('.db'))
    .sort();
  const keep = getKeep();
  while (files.length > keep) {
    const oldest = files.shift();
    try { fs.unlinkSync(path.join(BACKUP_DIR, oldest)); } catch {}
    console.log(`[backup] 清理过期备份: ${oldest}`);
  }
}

function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 启动即检查当日是否已备份；随后每 30 分钟检查，命中 02:00-02:59 窗口且当日未备份则执行
export function startBackupScheduler() {
  ensureDir();
  let lastRunDate = null;
  const check = () => {
    try {
      const hour = new Date().getHours();
      if (lastRunDate === null) {
        const has = fs.readdirSync(BACKUP_DIR).some((f) => f.startsWith(`asset-${todayStamp()}`));
        if (!has && fs.existsSync(DB_FILE)) {
          backupNow().catch((e) => console.error('[backup] 启动备份失败:', e.message));
        }
        lastRunDate = todayStamp();
        return;
      }
      const backupHour = getConfig('backup.hour');
      if (hour === backupHour && lastRunDate !== todayStamp() && fs.existsSync(DB_FILE)) {
        backupNow().then(() => { lastRunDate = todayStamp(); })
          .catch((e) => console.error('[backup] 定时备份失败:', e.message));
      }
    } catch (e) {
      console.error('[backup] 调度检查失败:', e.message);
    }
  };
  check();
  setInterval(check, 30 * 60 * 1000).unref();
  console.log(`[backup] 定时备份已启动（每日 ${String(getConfig('backup.hour')).padStart(2, '0')}:00，保留最近 ${getKeep()} 份）`);
}
