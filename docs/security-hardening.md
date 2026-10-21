# 安全加固手册

> 本文档详细解释系统的安全架构设计、认证授权机制、防御策略及最佳实践。

## 目录

- [安全架构总览](#安全架构总览)
- [认证机制 (JWT)](#认证机制-jwt)
- [密码哈希 (bcrypt)](#密码哈希-bcrypt)
- [权限控制 (RBAC)](#权限控制-rbac)
- [攻击防护](#攻击防护)
- [数据加密](#数据加密)
- [安全最佳实践](#安全最佳实践)

---

## 安全架构总览

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Client     │────▶│  Express JS  │────▶│   SQLite     │
│  (Vue 3)     │◀────│   Backend    │◀────│   Database   │
└──────────────┘     └──────┬───────┘     └──────────────┘
                            │
              ┌─────────────┼─────────────┐
              ▼             ▼             ▼
       ┌──────────┐  ┌──────────┐  ┌──────────┐
       │ JWT Auth │  │ RBAC     │  │ Helmet   │
       │ Middleware│ │ Guard    │  │ Headers  │
       └──────────┘  └──────────┘  └──────────┘
```

### 核心安全措施

1. **身份认证**: JWT Bearer Token + 15 分钟短期 access token + refresh token
2. **密码存储**: bcrypt cost factor 12 (预计升级成本 100ms/hash)
3. **权限矩阵**: 4 大角色 × 30+ 细粒度权限点 (资源：动作模式)
4. **请求限流**: 登录接口防爆破 (5 次失败锁定 10 分钟)
5. **安全头**: Helmet.js 配置 CSP/HSTS/XSS 防护
6. **审计日志**: 所有写操作记录到 `operation_logs` 表

---

## 认证机制 (JWT)

### Token 结构设计

```javascript
// Payload 结构
{
  userId: number,       // 用户 ID (来自 users.id)
  username: string,     // 用户名 (用于显示)
  role: string,         // 角色 key (如 administrator)
  iat: number,          // 签发时间 (timestamp)
  exp: number           // 过期时间 (timestamp, iat + 15min)
}
```

### Token 生命周期

```
Login → Access Token (15min) 
  ├─ 刷新：/auth/refresh → New Access Token
  └─ 过期：401 Unauthorized → 重定向登录页

Refresh Token (7 days)
  ├─ 刷新：/auth/refresh → New Refresh Token
  └─ 过期：清除本地存储，强制重新登录
```

### JWT Secret 管理

**Phase 2 实现:**
- Secret 从环境变量 `process.env.JWT_SECRET` 读取
- 首次启动若未提供则自动生成 64 字符十六进制随机密钥
- 生成的密钥打印至控制台（要求手动保存）
- 密钥轮换策略：每年更换一次，保留旧密钥 30 天用于验证存量 token

### 密钥生成示例 (Phase 2)

```javascript
import crypto from 'crypto';

export function generateSecret() {
  return crypto.randomBytes(32).toString('hex'); // 64 chars
}

// 输出示例
console.log(generateSecret());
// -> "a1b2c3d4e5f6..." (64 字符随机字符串)
```

---

## 密码哈希 (bcrypt)

### 算法参数

```javascript
const bcryptCostFactor = 12; // 当前生产配置

// bcrypt.hash(password, saltRounds)
const hashedPassword = await bcrypt.hash('admin123', bcryptCostFactor);
// 输出：$2b$12$xxxxxxxxxx (60 字符，包含 salt 和 cost)
```

### Cost Factor 选择依据

| Cost | 耗时/hash | 安全性 | 适用场景 |
|------|----------|--------|---------|
| 10 | ~50ms | 中等 | 低价值应用 (不推荐) |
| **12** | **~100ms** | **高** | **生产环境推荐** |
| 15 | ~400ms | 极高 | 金融/医疗等高敏感场景 |

### 密码升级策略

**现有用户：**
- 旧密码仍可使用（cost 10 生成的 hash）
- 登录后自动 re-hash 升级到 cost 12
- 异步转换，无感知体验

**新用户：**
- 直接 cost 12 哈希存储
- 首次登录无需二次升级

---

## 权限控制 (RBAC)

### 角色矩阵

| 角色 | 资产 | 部门 | 用户 | 报表 | 设置 |
|------|------|------|------|------|------|
| Administrator | CRUD | CRUD | CRUD | View | CRUD |
| Asset Manager | CRUD | View | View | View | View |
| Operator | Create/View | View | N/A | View | N/A |
| Viewer | View Only | View | N/A | View | N/A |

### Permission 命名规范

```
<resource>:<action>
```

示例：
- `assets:create` → 创建资产
- `assets:update` → 更新资产（含部分字段）
- `assets:delete` → 物理/软删除资产
- `users:view` → 查看用户列表（不含密码字段）

### requirePermission() 中间件流程

```javascript
// 伪代码
1. Extract Authorization header → Bearer <token>
2. Decode JWT → extract userId + role
3. Query permissions table → get role's permission list
4. Check if requested permission exists in list?
   ✅ Yes → next()
   ❌ No → 403 Forbidden + audit log
```

---

## 攻击防护

### 登录防爆破

**策略:**
```javascript
// src/routes/auth.js
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MS = 10 * 60 * 1000; // 10 分钟

// 每次失败：
1. Increment attempt counter in cache (Redis/Memory)
2. If attempts >= 5:
   - Set lock expiry to NOW + LOCK_DURATION_MS
   - Return 423 Locked + message "账户临时锁定，请 10 分钟后重试"
3. 成功后：Reset counter to 0
```

**数据库支持:**
`users.last_login_attempt`, `users.lock_until` 字段

### 请求限流

**全局限流:**
```javascript
import rateLimit from 'express-rate-limit';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 分钟
  max: 100, // 每 IP 最多 100 次请求
  message: { error: '请求过于频繁，请稍后再试' }
});

app.use(limiter);
```

### SQL 注入防护

**措施:**
1. 所有数据库查询使用参数化占位符 (`?`)
2. 禁止拼接用户输入到 SQL 字符串
3. 使用 `better-sqlite3` 的预编译 API（内置防护）

**示例:**
```javascript
// ✅ Safe
db.prepare('SELECT * FROM assets WHERE category_id = ?').get(categoryId);

// ❌ Dangerous (禁止!)
db.prepare(`SELECT * FROM assets WHERE category_id = ${categoryId}`).get();
```

---

## 数据加密

### 传输加密

- **HTTPS 强制**: 生产环境必须配置 SSL 证书
- **HSTS Header**: `Strict-Transport-Security: max-age=31536000`

### 存储加密

**当前范围:**
- 密码哈希 (bcrypt)
- JWT Secret (内存存储，不落盘)

**未来扩展:**
- 敏感字段 (身份证号、银行卡号) AES-256 加密存储
- 密钥管理系统 (KMS) 集成

---

## 安全最佳实践

### 开发阶段

- [ ] 禁止硬编码密钥/密码（使用.env 模板）
- [ ] 运行 `npm audit` 确保零漏洞
- [ ] 使用 ESLint 规则检测 console.log/secret 泄露
- [ ] 代码审查重点：权限校验、SQL 参数化、输入验证

### 生产部署

- [ ] JWT_SECRET 必须修改为随机生成且≥32 字符
- [ ] 关闭调试模式 (`NODE_ENV=production`)
- [ ] 配置防火墙只开放 80/443 端口
- [ ] 定期备份数据库 + 附件（每日 + 异地）
- [ ] 监控日志中的异常行为（多次 401/403）

### 应急响应

**场景 1: Token 泄露**
```bash
# 立即措施:
1. 重置 JWT_SECRET (导致所有 token 失效)
2. 通知用户重新登录
3. 审查日志查找异常访问记录
```

**场景 2: 数据库被入侵**
```bash
# 立即措施:
1. 停止服务 (pm2 stop asset-system)
2. 恢复最近备份 (from backups/)
3. 旋转所有密钥 (JWT_SECRET + 数据库密码)
4. 提交安全事件报告
```

---

*本文档持续更新，最后修订：2026-10-21*
