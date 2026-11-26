import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import db from './db.js';
import { getCurrentType } from './dbManager.js';
import { initSchema } from './init.js';
import { getConfig, seedConfigs } from './configCenter.js';
import authRouter from './routes/auth.js';
import masterRouter from './routes/master.js';
import departmentsRouter from './routes/departments.js';
import assetRouter from './routes/assets.js';
import businessRouter from './routes/business.js';
import importRouter from './routes/import.js';
import settingsRouter from './routes/settings.js';
import warningsRouter from './routes/warnings.js';
import batchRouter from './routes/batch.js';
import reportsRouter from './routes/reports.js';
import monitoringRouter from './routes/monitoring.js';
import messagesRouter from './routes/messages.js';
import permissionsRouter from './routes/permissions.js';
import runtimeConfigRouter from './routes/runtimeConfig.js';
import docsRouter from './routes/docs.js';
import { auth, parseCookies } from './routes/auth.js';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { startBackupScheduler } from './backup.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 初始化表结构后，将运行时配置种子写入 system_configs（幂等）。
// 之后端口/CORS/限流等均以配置中心为准，部署后无需再改源码或 .env。
initSchema(db, { dbType: getCurrentType() || 'sqlite' });
try { seedConfigs(); } catch (e) { console.warn('[configCenter] 配置种子写入失败:', e.message); }

const app = express();
// 反向代理（Nginx 等）部署时开启「信任反向代理」，
// 使限流与安全日志按 X-Forwarded-For 的真实客户端 IP 生效（否则全站共享代理 IP 的限流额度，正常用户会被误锁）
if (getConfig('server.trustProxy')) {
  app.set('trust proxy', 1);
}
const PORT = getConfig('server.port');
const NODE_ENV = process.env.NODE_ENV || 'development';
const LOG_DIR = path.join(__dirname, '../logs');

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

function writeLog(type, message) {
  const timestamp = new Date().toISOString();
  const logFile = path.join(LOG_DIR, `${type}-${new Date().toISOString().split('T')[0]}.log`);
  const logLine = `[${timestamp}] [${type.toUpperCase()}] ${message}\n`;
  fs.appendFileSync(logFile, logLine, 'utf8');
}

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  writeLog('error', `Uncaught Exception: ${err.message}\n${err.stack}`);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection:', reason);
  writeLog('error', `Unhandled Rejection: ${reason}`);
});

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const corsOptions = {
  origin: function (origin, callback) {
    const configured = getConfig('cors.origins');
    const allowedOrigins = configured
      ? configured.split(',').map(s => s.trim()).filter(Boolean)
      : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000'];

    if (!origin || allowedOrigins.indexOf(origin) !== -1 || NODE_ENV === 'development') {
      callback(null, true);
    } else {
      callback(new Error('CORS not allowed'));
    }
  },
  credentials: true
};

// P3-4 安全响应头 + CSP（图片允许 data:，样式允许内联以兼容 Element Plus，禁止内联脚本）
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'style-src': ["'self'", "'unsafe-inline'"],
      'script-src': ["'self'"],
      'connect-src': ["'self'"],
      'frame-ancestors': ["'none'"],
      // 本应用为纯 HTTP 服务（开发/内网），必须移除该默认指令：
      // 它会把所有 http 子资源强制升级为 https，localhost 因属"潜在可信源"被豁免，
      // 但用局域网 IP（如 192.168.x.x）访问时子资源全部 ERR_SSL_PROTOCOL_ERROR
      'upgrade-insecure-requests': null
    }
  },
  crossOriginEmbedderPolicy: false,
  // 这两个头在纯 HTTP + 局域网 IP 场景下会被浏览器判定"不可信来源"而忽略，
  // 只产生控制台告警、无实际收益，故关闭（生产 HTTPS 部署时可按需恢复）
  crossOriginOpenerPolicy: false,
  originAgentCluster: false
}));

app.use(cors(corsOptions));
// 2MB 上限：覆盖 Excel 导入 JSON 载荷（单次最多 5000 行）并收紧攻击面
app.use(express.json({ limit: '2mb' }));
// 解析 Cookie（供 JWT 鉴权读取 das_token / das_refresh）
app.use((req, res, next) => {
  req.cookies = parseCookies(req);
  next();
});
// 上传文件需登录后方可访问（防止未授权访问 /uploads 下的文件）
app.use('/uploads', auth, express.static(uploadDir));
// 站点图标：浏览器对每个源都会自动请求 /favicon.ico，缺省时产生 404 噪音
app.get('/favicon.ico', (req, res) => res.sendFile(path.join(__dirname, '../public/favicon.ico')));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: getConfig('api.rateLimit'),
  standardHeaders: true,
  legacyHeaders: false,
});

// P3-3 可观测性：结构化请求日志 + 指标
const metrics = { requests: 0, errors4xx: 0, errors5xx: 0, slowRequests: 0, startedAt: Date.now() };
export function __getMetrics() { return { ...metrics, uptimeMs: Date.now() - metrics.startedAt }; }
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    metrics.requests++;
    if (res.statusCode >= 400 && res.statusCode < 500) metrics.errors4xx++;
    if (res.statusCode >= 500) metrics.errors5xx++;
    if (ms > 1000) metrics.slowRequests++;
    if (req.path.startsWith('/api/') && (ms > 500 || res.statusCode >= 500)) {
      writeLog(res.statusCode >= 500 ? 'error' : 'warn',
        JSON.stringify({ t: new Date().toISOString(), method: req.method, path: req.originalUrl, status: res.statusCode, ms, user: req.user?.username || null }));
    }
  });
  next();
});

app.use('/api/', apiLimiter);

app.use('/api/auth', authRouter);
app.use('/api/master', masterRouter);
app.use('/api/departments', departmentsRouter);
app.use('/api/assets', assetRouter);
app.use('/api/business', businessRouter);
app.use('/api/data', importRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/warnings', warningsRouter);
app.use('/api/batch', batchRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/monitoring', monitoringRouter);
app.use('/api/messages', messagesRouter);
app.use('/api/permissions', permissionsRouter);
app.use('/api/runtime-config', runtimeConfigRouter);
app.use('/api/docs', docsRouter);

app.get('/api/health', (req, res) => {
  const mem = process.memoryUsage();
  let dbOk = true;
  try { db.prepare('SELECT 1').get(); } catch { dbOk = false; }
  res.json({
    status: dbOk ? 'ok' : 'degraded',
    time: new Date().toISOString(),
    uptime: process.uptime(),
    environment: NODE_ENV,
    version: (() => {
      const override = getConfig('display.version');
      if (override) return override;
      try {
        return 'v' + JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8')).version;
      } catch {
        return process.env.npm_package_version || 'v1.3.1';
      }
    })(),
    db: { type: getCurrentType() || 'sqlite', ok: dbOk },
    memory: { rssMB: Math.round(mem.rss / 1048576), heapUsedMB: Math.round(mem.heapUsed / 1048576) },
    metrics: { requests: metrics.requests, errors4xx: metrics.errors4xx, errors5xx: metrics.errors5xx }
  });
});

// P3-3 指标端点（仅管理员）
app.get('/api/metrics', auth, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '仅管理员可查看指标' });
  res.json({ ...__getMetrics(), memory: process.memoryUsage().rss, node: process.version });
});

app.use((req, res, next) => {
  const error = new Error('接口不存在');
  error.status = 404;
  error.isClientError = true;
  next(error);
});

app.use((err, req, res, next) => {
  const statusCode = err.status || 500;
  const isProduction = NODE_ENV === 'production';
  const isClientError = statusCode >= 400 && statusCode < 500;
  const shouldLog = !err.isClientError || statusCode >= 500;
  
  if (shouldLog) {
    writeLog('error', `[${req.method}] ${req.url} - Status: ${statusCode}\nError: ${err.message}\nStack: ${err.stack}`);
  } else {
    writeLog('warn', `[${req.method}] ${req.url} - Status: ${statusCode} - ${err.message}`);
  }
  
  if (isProduction) {
    res.status(statusCode).json({ error: statusCode >= 500 ? '服务器内部错误' : err.message });
  } else {
    if (isClientError) {
      res.status(statusCode).json({ error: err.message });
    } else {
      console.error('Error:', err);
      res.status(statusCode).json({ 
        error: err.message || '服务器内部错误',
        stack: err.stack
      });
    }
  }
});

const server = app.listen(PORT, () => {
  console.log(`\n设备资产管理系统后端服务已启动:`);
  console.log(`  环境: ${NODE_ENV}`);
  console.log(`  地址: http://localhost:${PORT}`);
  console.log(`  数据库: ${path.join(__dirname, '../data/asset.db')}`);
  console.log(`  日志目录: ${LOG_DIR}`);

  if (NODE_ENV !== 'production') {
    console.warn('[安全提示] 当前为开发模式，错误信息可能向客户端泄露堆栈。生产部署请设置 NODE_ENV=production。');
  }
  if (NODE_ENV === 'production' && !getConfig('cors.origins')) {
    console.warn('[安全提示] 生产环境未配置 CORS 允许来源，将回退到内置白名单；可在「系统设置 > 运行配置」中修改（重启生效）。');
  }
  const dbType = getCurrentType() || 'sqlite';
  if (dbType !== 'sqlite') {
    console.warn(`\n[数据库提示] 当前数据库类型为 "${dbType}"。MySQL/SQL Server 为实验性适配，Access 为只读；可在「系统设置 > 数据库连接」中切换回 SQLite。`);
  }
  console.warn('[安全提示] 默认管理员账号 admin/admin123 已启用强制改密，请首次登录后立即修改密码。');

  writeLog('info', `Server started on port ${PORT}, environment: ${NODE_ENV}`);
  startBackupScheduler();
});

process.on('SIGTERM', () => {
  console.log('Shutting down gracefully...');
  server.close(() => {
    writeLog('info', 'Server shutdown completed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('Shutting down gracefully...');
  server.close(() => {
    writeLog('info', 'Server shutdown completed');
    process.exit(0);
  });
});