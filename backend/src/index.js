import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import db from './db.js';
import { initSchema } from './init.js';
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
import docsRouter from './routes/docs.js';
import rateLimit from 'express-rate-limit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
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

initSchema(db);

const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const corsOptions = {
  origin: function (origin, callback) {
    const allowedOrigins = process.env.CORS_ORIGINS 
      ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
      : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000'];
    
    if (!origin || allowedOrigins.indexOf(origin) !== -1 || NODE_ENV === 'development') {
      callback(null, true);
    } else {
      callback(new Error('CORS not allowed'));
    }
  },
  credentials: true
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.static(uploadDir));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: parseInt(process.env.API_RATE_LIMIT || '300'),
  standardHeaders: true,
  legacyHeaders: false,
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
app.use('/api/docs', docsRouter);

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    time: new Date().toISOString(),
    uptime: process.uptime(),
    environment: NODE_ENV,
    version: process.env.npm_package_version || 'v1.0.0'
  });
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
  console.log(`  默认账号: admin / admin123\n`);
  
  writeLog('info', `Server started on port ${PORT}, environment: ${NODE_ENV}`);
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