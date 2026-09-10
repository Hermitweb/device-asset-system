# 设备资产管理系统 部署文档

> 适用版本：**v1.0.0**（2026-09）　|　面向读者：运维 / 部署人员
>
> 本文档所有配置项、端口、命令与限制均依据 v1.0.0 源码核实编写。

---

## 1. 部署架构概览

系统为前后端分离架构，生产环境推荐部署形态：

```
浏览器 ──HTTPS──▶ Nginx（80/443）
                  ├── /          → 前端静态资源（frontend/dist，SPA history 模式）
                  ├── /api/      → 反向代理 → Node.js 后端（127.0.0.1:3000）
                  └── /uploads/  → 反向代理 → Node.js 后端（上传文件，需登录鉴权）
                                          │
                                          ▼
                                   SQLite（backend/data/asset.db）
```

要点：

- 后端仅监听 3000 端口（可用 `PORT` 修改），**不托管前端静态资源**（`backend/src/index.js` 只挂载了 `/uploads`），前端 `dist` 必须由 Nginx 或其他静态服务器承载；
- `/uploads/`（资产图片、系统 Logo）由后端鉴权后输出，Nginx 必须将其一并反代到后端，否则上传的图片无法显示；
- 数据库默认 SQLite，零外部依赖，单机即可完整运行。

## 2. 环境要求

| 项目 | 要求 |
|------|------|
| Node.js | **≥ 18.0.0**（推荐 20 LTS；后端 `package.json` 使用 ESM） |
| npm | ≥ 9.x（或 pnpm ≥ 8.x） |
| 操作系统 | Windows 10+ / macOS 12+ / Ubuntu 20.04+ |
| 数据库 | 无外部依赖（默认 SQLite，内置于后端） |
| 网络 | 对外仅开放 80/443；3000 端口建议仅对本机（Nginx）开放 |

### ⚠️ 关于 better-sqlite3（重要）

后端依赖 `better-sqlite3`（原生 C++ 模块），其**预编译二进制与 Node 大版本严格绑定**。以下场景会触发原生模块版本不匹配，导致启动时报 `NODE_MODULE_VERSION` 不兼容或 `Could not locate the bindings file`：

- 升级 / 更换 Node 大版本后（如 18 → 20）沿用旧的 `node_modules`；
- 把 `node_modules` 拷贝到另一台 Node 版本不同的机器；
- `npm install` 时预编译二进制下载失败，回退到本地编译但缺少编译工具链。

处理方法：

```bash
cd backend
npm rebuild better-sqlite3     # 按当前 Node 版本重新编译绑定
# 若仍失败，删除后重装：
rm -rf node_modules package-lock.json && npm install
```

Linux 下本地编译需要 `make`、`g++`（Ubuntu：`apt install -y build-essential python3`）；Windows 下需要 Visual Studio Build Tools。正常情况下会直接命中预编译二进制，无需编译。

## 3. 获取代码与安装依赖

```bash
git clone https://github.com/Hermitweb/device-asset-system.git
cd device-asset-system

# 后端依赖
cd backend
npm install

# 前端依赖
cd ../frontend
npm install
```

安装完成后，后端目录会自动生成：

```
backend/
├── data/        # SQLite 数据库（asset.db）与多数据库配置（db_config.json），首次启动自动创建
├── logs/        # 运行日志（info/warn/error-YYYY-MM-DD.log），首次启动自动创建
├── uploads/     # 上传文件（Logo、资产图片），首次启动自动创建
└── backups/     # 自动备份文件，首次备份时自动创建
```

## 4. 环境变量配置（.env）

后端通过 dotenv 读取 `backend/.env`（参考 `backend/.env.example`）：

```bash
cd backend
cp .env.example .env
```

以下为代码实际读取的全部环境变量（`backend/src/index.js`、`backend/src/routes/auth.js`、`backend/src/backup.js`）：

| 变量 | 必填 | 默认值 | 说明 |
|------|:----:|--------|------|
| `NODE_ENV` | 生产必填 | `development` | `production` 时：关闭错误堆栈向客户端泄露、Cookie 附加 `Secure` 标志 |
| `JWT_SECRET` | **生产必填** | 无 | JWT 签名密钥，生产须为 **≥32 字节强随机值**（`openssl rand -hex 32`）。生产未设置**直接拒绝启动**；开发未设置则使用一次性随机密钥（重启即失效）并告警 |
| `JWT_ACCESS_TTL` | 否 | `15m` | 访问令牌有效期（支持 `s/m/h/d` 单位）。未设置时**回退**读取 `JWT_EXPIRES_IN` |
| `JWT_REFRESH_TTL` | 否 | `7d` | 刷新令牌有效期（存于 HttpOnly Cookie，路径 `/auth`） |
| `JWT_ISSUER` | 否 | `device-asset-system` | 令牌签发者（issuer） |
| `JWT_AUDIENCE` | 否 | `device-asset-system-client` | 令牌受众（audience） |
| `BCRYPT_ROUNDS` | 否 | `10` | 密码 bcrypt 哈希轮数 |
| `CORS_ORIGINS` | 生产建议 | `http://localhost:5173,http://localhost:5174,http://localhost:3000` | 允许的跨域来源，逗号分隔；生产建议显式设置为实际站点域名 |
| `PORT` | 否 | `3000` | 后端监听端口 |
| `API_RATE_LIMIT` | 否 | `300` | `/api/*` 全局限流（次/分钟） |
| `BACKUP_KEEP` | 否 | `14` | 自动备份保留份数 |

> **注意**：旧版 `.env.example` 中的 `JWT_EXPIRES_IN=24h` 代码从未读取，属无效配置。现已改为兼容回退——未设置 `JWT_ACCESS_TTL` 时才会回退读取 `JWT_EXPIRES_IN`（仅作用于访问令牌，刷新令牌不受影响）。新部署请统一使用 `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` 两项，并删除 `JWT_EXPIRES_IN`；存量部署若不改配置，原有 `JWT_EXPIRES_IN` 将继续生效。

生产 `.env` 示例：

```ini
NODE_ENV=production
JWT_SECRET=<openssl rand -hex 32 的输出>
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=7d
BCRYPT_ROUNDS=12
CORS_ORIGINS=https://assets.example.com
PORT=3000
API_RATE_LIMIT=300
BACKUP_KEEP=14
```

切勿将真实 `.env` 提交到仓库。

## 5. 开发环境启动

```bash
# 终端 1：后端（http://localhost:3000）
cd backend
npm run dev          # node --watch，代码变更自动重启

# 终端 2：前端（http://localhost:5173）
cd frontend
npm run dev          # Vite 开发服务器，已配置 /api 代理到 localhost:3000
```

首次启动后端时会自动完成初始化（`backend/src/init.js`）：

- 创建全部数据表（业务表、系统配置、通知、令牌黑名单、安全审计等共 17 张）；
- 创建默认管理员账号（见下）；
- 写入默认基础数据：7 个部门（人力资源部、行政部、财务部、市场部、研发部、销售部、生产部）、6 个资产类别（机器设备、电子设备、其他设备、办公家具、运输工具、低值易耗）、8 个存放地点。

**默认账号**（仅此一个，由系统自动创建）：

| 用户名 | 密码 | 角色 |
|--------|------|------|
| `admin` | `admin123` | 系统管理员（全部权限） |

> 该账号密码以 bcrypt 哈希存储，且带有 `force_pwd_change` 标记：**首次登录会被强制跳转到修改密码页面**，修改成功后自动注销并要求重新登录。其他角色账号（manager/operator/viewer 等）请由管理员登录后在「用户管理」中创建。
>
> 生产环境务必在首次登录后立即修改该密码（系统会强制要求）。

启动成功后，后端控制台会输出运行环境、监听地址（`http://localhost:3000`）、数据库文件路径与日志目录，并出现 `[backup] 定时备份已启动` 提示。

## 6. 生产部署

### 6.1 构建前端

```bash
cd frontend
npm run build        # 产物输出到 frontend/dist/
```

构建采用按需引入与手动分包（echarts/exceljs 独立 chunk，均为懒加载路由专用），首屏体积已优化（约 276KB）。将 `dist/` 目录部署到服务器（下文以 `/var/www/device-asset/dist` 为例）。

### 6.2 PM2 托管后端

后端为纯 Node.js ESM 应用，入口 `src/index.js`：

```bash
npm install -g pm2
```

在项目根目录创建 `ecosystem.config.cjs`：

```javascript
module.exports = {
  apps: [
    {
      name: 'device-asset-backend',
      cwd: './backend',
      script: 'src/index.js',
      instances: 1,            // SQLite 单文件库，请保持单实例
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000
        // JWT_SECRET 等敏感项建议通过环境变量注入，而非写入文件
      }
    }
  ]
};
```

```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup        # 配置开机自启（按提示执行输出的命令）
pm2 logs device-asset-backend   # 查看日志
```

> **务必保证单实例运行**：默认 SQLite 数据库不支持多进程并发写入。如需横向扩展，请先切换到 MySQL 并自行评估（见第 7 节兼容性说明）。

### 6.3 Nginx 配置

```nginx
# /etc/nginx/conf.d/device-asset.conf
server {
    listen 80;
    server_name assets.example.com;
    return 301 https://$host$request_uri;      # HTTP 全部跳转 HTTPS
}

server {
    listen 443 ssl http2;
    server_name assets.example.com;

    ssl_certificate     /etc/nginx/ssl/assets.example.com.pem;
    ssl_certificate_key /etc/nginx/ssl/assets.example.com.key;
    ssl_protocols       TLSv1.2 TLSv1.3;

    # 请求体上限：与后端 express.json({ limit: '2mb' }) 对齐（覆盖单次 5000 行 Excel 导入 JSON 载荷）
    client_max_body_size 2m;

    # Gzip 压缩
    gzip on;
    gzip_min_length 1k;
    gzip_comp_level 5;
    gzip_types text/plain text/css application/json application/javascript
               application/x-javascript text/xml application/xml image/svg+xml;

    # 前端静态资源（SPA history 路由回退）
    location / {
        root  /var/www/device-asset/dist;
        index index.html;
        try_files $uri $uri/ /index.html;     # 刷新/直达路由不 404 的关键
        # 静态资源长缓存（文件名带 hash）
        location ~* \.(js|css|png|jpg|jpeg|gif|svg|woff2?)$ {
            root /var/www/device-asset/dist;
            expires 30d;
            add_header Cache-Control "public, immutable";
        }
    }

    # API 反向代理（保持 /api 前缀原样传递）
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # 上传文件（由后端鉴权后输出，不能改由 Nginx 直出）
    location /uploads/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

> **HTTPS 是生产硬性要求，不是可选项**：`NODE_ENV=production` 时，后端签发的认证 Cookie（`das_token` / `das_refresh`）会附加 `Secure` 标志，浏览器只在 HTTPS 连接上回传该 Cookie。若生产环境以纯 HTTP 访问，将出现**能登录成功但随后所有接口 401 / 无法保持登录**的现象。

### 6.4 Docker 部署（可选）

参考 `backend/Dockerfile`：

```dockerfile
FROM node:20-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 3000
CMD ["node", "src/index.js"]
```

```yaml
# docker-compose.yml
services:
  backend:
    build: { context: ./backend }
    ports: ["3000:3000"]
    environment:
      - NODE_ENV=production
      - JWT_SECRET=change-me-to-a-32-byte-random-secret
    volumes:
      - ./backend/data:/app/data
      - ./backend/logs:/app/logs
      - ./backend/uploads:/app/uploads
      - ./backend/backups:/app/backups
    restart: unless-stopped
```

注意：Alpine 基础镜像下 `better-sqlite3` 需额外安装 `python3 make g++` 才能编译原生模块，建议使用 Debian 系镜像。前端 `dist` 仍建议由 Nginx 承载。

## 7. 多数据库配置

后端内置 SQL 方言翻译层（`backend/src/sqlDialect.js`），同一套路由可运行在 SQLite / MySQL / SQL Server（MSSQL）上；此外支持 Access（只读）。

**当前兼容状态（v1.0.0）**：

| 数据库 | 状态 | 说明 |
|--------|------|------|
| SQLite | ✅ 完整支持（**生产推荐**） | 默认数据库，发布前全部回归验证基于此完成 |
| MySQL | ⚠️ 实验性 | 方言层已覆盖 `datetime()`、`INSERT OR IGNORE`、`ON CONFLICT ... DO UPDATE`、`LIMIT` 的翻译，可连接使用，但未做完整回归 |
| SQL Server | ⚠️ 实验性，**已知功能受限** | 见下方限制说明 |
| Access | 🔒 只读 | 仅用于读取历史 Access 数据，或将其导入 SQLite |

### MSSQL 已知限制

方言翻译层对以下 SQLite 语法在 MSSQL 目标下会**明确抛出错误**（这是设计行为，用于避免静默数据错误）：

- `INSERT OR IGNORE INTO ...`（冲突跳过语义，MSSQL 需改用 MERGE）；
- `ON CONFLICT(...) DO UPDATE SET ...`（upsert 语义，MSSQL 需改用 MERGE）。

而这两类语句当前出现在：登出令牌黑名单写入、Excel 批量导入、系统配置保存（系统设置/角色权限/预警关闭）等路径。因此 **MSSQL 模式下这些功能会直接报错**。生产环境请使用 SQLite（单机）或 MySQL（需自行充分测试）。

### 配置方式

数据库连接信息保存在 `backend/data/db_config.json`（非 `.env`），也可通过管理员界面「系统设置 → 数据库连接」在线修改：

```json
{
  "type": "sqlite",
  "sqlite": { "filename": "asset.db" },
  "mysql":  { "host": "localhost", "port": 3306, "user": "root", "password": "", "database": "asset_system" },
  "mssql":  { "server": "localhost", "port": 1433, "user": "sa", "password": "", "database": "asset_system", "options": { "encrypt": false } },
  "access": { "filename": "", "password": "" }
}
```

- `type` 取值：`sqlite` / `mysql` / `mssql` / `access`；
- SQLite 的 `filename` 相对 `backend/data/` 目录解析；
- MySQL / MSSQL 连接池上限为 5 个连接；
- Access 文件名支持绝对路径或相对 `backend/data/` 的路径，如数据库加密需填写密码。

切换流程（界面操作）：管理员登录 → 系统设置 → 数据库连接 → 选择类型并填写连接信息 → **测试连接** → **应用并切换**。若因误配置导致后端无法启动，直接编辑 `db_config.json` 将 `type` 改回 `sqlite` 后重启即可。

> 注意：切换数据库**不会自动迁移数据**。原库数据需通过「数据导入」或资产 Excel 导入导出功能自行同步；Access 数据可在数据库连接页签中「一键导入到 SQLite」。

## 8. 备份与恢复

### 自动备份（默认开启）

由 `backend/src/backup.js` 实现，随后端启动自动运行：

| 项目 | 值 |
|------|-----|
| 备份目录 | `backend/backups/` |
| 备份频率 | 每日 **02:00**（每 30 分钟检查一次触发窗口） |
| 保留策略 | 最近 **14** 份（`BACKUP_KEEP` 可调），超期自动清理 |
| 备份方式 | SQLite 在线备份 API（对 WAL 模式安全，不长时间锁库） |
| 启动补偿 | 服务启动时若当日尚无备份，立即执行一次 |

备份文件命名：`asset-YYYY-MM-DDThh-mm-ss.db`。启动日志会打印 `[backup] 定时备份已启动（每日 02:00，保留最近 14 份）`。

### 手动备份

**方式一：直接调用备份模块（推荐，WAL 安全）**

```bash
cd backend
node -e "import('./src/backup.js').then(m => m.backupNow()).then(p => console.log('已备份到', p))"
```

**方式二：sqlite3 命令行**

```bash
sqlite3 backend/data/asset.db ".backup 'backend/backups/manual-$(date +%F).db'"
```

**方式三：停机冷拷贝**：停止后端后复制 `backend/data/asset.db`（WAL 模式请连同 `asset.db-wal`、`asset.db-shm` 一起复制，或先执行 `PRAGMA wal_checkpoint(TRUNCATE);`）。

> MySQL 模式请使用 `mysqldump` 等数据库原生工具备份；系统设置中的「备份」按钮当前仅返回操作提示，不执行实际备份动作。

### 恢复

```bash
pm2 stop device-asset-backend       # 或其他方式停止后端
cp backend/data/asset.db backend/data/asset.db.broken     # 保留现场
cp backend/backups/asset-2026-09-01T02-00-00.db backend/data/asset.db
rm -f backend/data/asset.db-wal backend/data/asset.db-shm
pm2 start device-asset-backend
```

恢复后建议抽查登录、资产列表等核心功能，并通过 `/api/health` 确认运行状态。

## 9. 健康检查与监控

### 健康检查端点（公开，可用于负载均衡/存活探针）

```bash
curl http://127.0.0.1:3000/api/health
```

响应示例（节选）：

```json
{
  "status": "ok",
  "uptime": 3600,
  "environment": "production",
  "version": "1.0.0",
  "db": { "type": "sqlite" },
  "memory": { "rssMB": 96, "heapUsedMB": 41 },
  "metrics": { "requests": 1024, "errors4xx": 3, "errors5xx": 0 }
}
```

### 指标端点（需管理员登录）

```bash
curl -X GET http://127.0.0.1:3000/api/metrics \
  -H "Cookie: das_token=<管理员访问令牌>"
```

返回累计请求数、4xx/5xx 计数、慢请求数（>1s）、进程运行时长、内存与 Node 版本。非管理员访问返回 403。

### 运行日志

- 位置：`backend/logs/`，按天分文件：`info-YYYY-MM-DD.log`、`warn-YYYY-MM-DD.log`、`error-YYYY-MM-DD.log`；
- 记录内容：慢请求（>500ms）与 5xx 错误（含结构化 JSON 行）、未捕获异常、进程启停；
- 系统内亦可由管理员在「系统监控」页面在线查看错误/警告/信息日志并过滤 404 噪音。

## 10. 生产安全检查清单

发布到生产前逐项核对（均对应代码中真实存在的机制）：

- [ ] **修改默认口令**：首次以 `admin/admin123` 登录后按系统强制要求修改（`force_pwd_change` 机制）；
- [ ] **设置 `JWT_SECRET`**：≥32 字节强随机值；生产缺失会导致启动失败（fail-fast）；
- [ ] **设置 `NODE_ENV=production`**：关闭错误堆栈泄露、启用 Secure Cookie；
- [ ] **启用 HTTPS**：生产 Cookie 带 `Secure` 标志，纯 HTTP 无法维持登录（见 6.3）；启用后建议在 `backend/src/index.js` 的 helmet CSP 中恢复 `upgrade-insecure-requests` 指令（开发/内网 HTTP 场景下已移除，避免局域网 IP 访问时子资源被强制升级 https）；
- [ ] **配置 `CORS_ORIGINS`**：显式设置为站点域名，避免回退内置白名单；
- [ ] **防火墙**：仅开放 80/443；3000 端口只允许 Nginx 所在本机访问；
- [ ] **限流确认**：全局 `/api` 限流默认 300 次/分钟（`API_RATE_LIMIT`），登录接口固定 20 次/15 分钟，按业务量评估调整；
- [ ] **备份验证**：确认 `backend/backups/` 出现当日备份文件，并实际演练一次恢复；
- [ ] **日志留存**：规划 `backend/logs/` 的轮转与归档（按天分文件，需外部清理策略）；
- [ ] **安全审计**：登录成功/失败、令牌无效、越权访问等事件写入 `security_logs` 表，可定期审查；
- [ ] **数据库**：使用默认 SQLite（或自行充分验证过的 MySQL），避免使用功能受限的 MSSQL；
- [ ] **上传目录**：`/uploads` 由后端鉴权输出，确认 Nginx 未将其改为静态直出。

## 11. 常见部署问题 FAQ

### Q1：启动报端口被占用（EADDRINUSE）

3000 端口被其他进程占用。用 `ss -lntp | grep 3000`（Linux）或 `netstat -ano | findstr :3000`（Windows）定位占用进程；或设置 `PORT=3001`（同时修改 Vite 代理 `frontend/vite.config.js` 与 Nginx `proxy_pass`）。

### Q2：启动报 better-sqlite3 相关错误（NODE_MODULE_VERSION / bindings file）

Node 版本与原生模块编译版本不匹配，或安装时编译失败。执行：

```bash
cd backend && npm rebuild better-sqlite3
```

仍失败则删除 `node_modules` 与 `package-lock.json` 后重装（详见第 2 节）。**换 Node 大版本后必须 rebuild。**

### Q3：前端页面向后端请求报跨域（CORS）错误

- 开发模式：确认后端已启动且 Vite 代理（`/api` → `localhost:3000`）未被修改；开发模式下后端放行任意来源，一般不会出现该错误；
- 生产模式：后端按 `CORS_ORIGINS` 白名单校验来源。将站点域名加入 `CORS_ORIGINS`（逗号分隔）后重启；若前后端同域（Nginx 同一 server 反代），则不存在跨域。

### Q4：生产环境登录成功后又跳回登录页 / 接口全部 401

原因：`NODE_ENV=production` 时认证 Cookie 附加 `Secure` 标志，而站点以 HTTP 访问，浏览器拒绝回传 Cookie。解决：为站点配置 HTTPS。

### Q5：Logo / 资产图片上传成功但不显示

上传文件由后端在 `/uploads` 路径下鉴权输出。检查 Nginx 是否已将 `/uploads/` 反代到后端（见 6.3）。另注意：Logo 后端仅接受 png/jpg/jpeg/gif（≤2MB），SVG 会被拒绝。

### Q6：页面刷新后 404（直接访问子路由 404）

SPA 使用 history 路由模式，Nginx 必须配置 `try_files $uri $uri/ /index.html;`（见 6.3）。

### Q7：误切换到 MySQL/MSSQL 后功能异常

将 `backend/data/db_config.json` 的 `type` 改回 `"sqlite"`，重启后端即可恢复 SQLite。MSSQL 模式下的已知报错（`INSERT OR IGNORE` / `ON CONFLICT` 不支持）见第 7 节。

### Q8：登录提示"登录尝试过于频繁"

登录接口限流为 20 次 / 15 分钟（IP 维度，内存态计数）。等待 15 分钟后重试，或重启后端进程重置计数。

### Q9：忘记管理员密码

若库中仍有其他管理员账号，可在「用户管理」或「系统设置 → 管理员」中重置；否则由运维在数据库层面处理，或删除 `backend/data/asset.db` 重建库（会清空全部数据）。

---

*本文档基于 v1.0.0 源码（commit e8d604a）编写。如代码演进导致行为变化，请以仓库最新代码为准。*
