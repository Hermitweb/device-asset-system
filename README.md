# 设备资产管理系统 (Device Asset Management System)

基于 Vue 3 + Node.js 构建的全栈式设备资产管理系统，支持资产全生命周期管理（入库 → 领用 → 调拨 → 维修 → 报废），适用于企事业单位、工厂、学校等需要精细化固定资产管理的场景。

![Release](https://img.shields.io/badge/Release-v1.2.0-blue.svg)
![License](https://img.shields.io/badge/License-MIT-green.svg)
![Node.js](https://img.shields.io/badge/Node.js-≥18-green.svg)
![Vue](https://img.shields.io/badge/Vue-3.x-4FC08D.svg)
![Express](https://img.shields.io/badge/Express-4.x-444444.svg)

---

## 文档

| 文档 | 说明 |
|------|------|
| [更新日志](CHANGELOG.md) | 版本变更记录（修复/安全/新增） |
| [项目信息文档](docs/project-info.md) | 项目定位、功能模块总览、角色权限矩阵、技术架构 |
| [部署文档](docs/deployment.md) | 环境要求、生产部署（PM2 / Nginx）、SQLite 备份恢复、安全检查清单 |
| [用户使用手册](docs/user-guide.md) | 登录与各模块操作指引、角色能力对照、常见问题 |
| [开发指南](docs/development.md) | 开发命令、目录结构、测试体系、回归审计脚本、已知坑 |
| [工程化指南](docs/engineering.md) | CI/CD 流水线、提交规范、依赖治理、日志管理 |
| [安全加固手册](docs/security-hardening.md) | JWT/bcrypt/RBAC 详解、攻击防护、最佳实践 |
| [架构审计报告](docs/architecture-audit-report.md) | 架构评审与加固记录 |
| [完整安全审计报告](docs/project-audit-2026-09-09.md) | 深度安全扫描、依赖审计、发现与处置全记录 |
| [多维度深度审查报告](docs/expert-review-2026-09-10.md) | 业务/架构/安全/性能/数据/运维十维审查、风险清单与整改排期 |

## 目录

- [功能特性](#功能特性)
- [技术栈](#技术栈)
- [系统架构](#系统架构)
- [目录结构](#目录结构)
- [快速开始](#快速开始)
- [部署流程](#部署流程)
- [API 文档](#api-文档)
- [默认账号](#默认账号)
- [数据库切换](#数据库切换)
- [常见问题](#常见问题)
- [开源声明](#开源声明)
- [贡献指南](#贡献指南)

---

## 功能特性

### 核心业务模块

| 模块 | 功能说明 |
|------|---------|
| 仪表盘 | 关键指标总览、预警通知、资产趋势图表 |
| 资产管理 | 资产登记、二维码/条码、分类管理、批量操作、Excel 导入导出 |
| 调拨管理 | 部门间资产调拨审批、流转记录 |
| 维修管理 | 维修申请、进度跟踪、成本记录 |
| 报废管理 | 报废审批流程、残值处理 |
| 盘点管理 | 盘点任务、批量扫码、差异报告导出 |
| 报表中心 | ECharts 可视化、多维度统计、自定义报表 |

### 系统管理模块

| 模块 | 功能说明 |
|------|---------|
| 用户管理 | 用户 CRUD、角色分配、密码重置 |
| 角色权限 | 细粒度权限控制（资源:动作 模式）、动态菜单 |
| 系统设置 | 基础配置、数据库切换、预警开关、系统监控 |
| 系统监控 | CPU/内存监控、数据库统计、在线服务状态 |
| 操作日志 | 完整审计日志、关键操作追溯 |
| API 文档 | Swagger UI 在线接口调试 |

### 增强特性

- ✅ **SQLite 唯一官方支持**：生产/开发/测试环境零配置单文件数据库，跨平台兼容
- ✅ 细粒度权限：4 大组 30+ 权限点、角色继承、动态路由守卫
- ✅ 预警通知：折旧到期、维修超时、闲置预警、可单条/全部关闭
- ✅ Excel 导入：导入模式选择、数据预览、实时校验、错误定位
- ✅ Excel 导出：多模板、自定义字段、大数据量流式导出
- ✅ 批量扫码：盘点批量扫码、扫码历史记录
- ✅ 响应式设计：PC/平板自适应、现代化 UI
- ✅ 生产就绪：JWT 随机密钥 + bcrypt cost=12、日志轮转、异常处理

---

## 技术栈

### 后端

- **Node.js** ≥ 18
- **Express** 4.x — HTTP 框架
- **better-sqlite3** — **唯一官方支持的 SQLite 驱动** (单文件、零配置、跨平台)
- **JSON Web Token (JWT)** — 身份认证
- **bcryptjs** — 密码加密
- **multer** — 文件上传
- **exceljs** — Excel 读写（含公式注入防护）
- **helmet** — 安全响应头
- **express-rate-limit** — 请求限流

### 前端

- **Vue 3** + `<script setup>` + Composition API
- **Vite** — 构建工具（HMR 开发）
- **Element Plus** — UI 组件库
- **Vue Router** — 路由管理
- **Axios** — HTTP 客户端
- **ECharts** — 数据可视化图表

---

## 系统架构

```
┌───────────────────────────────────────────────────────┐
│                     Client (浏览器)                     │
└─────────────────────────┬─────────────────────────────┘
                          │ HTTPS / HTTP
                          ▼
┌───────────────────────────────────────────────────────┐
│               Frontend (Vue 3 + Vite)                 │
│  ┌────────────────┐  ┌────────────────┐              │
│  │  Views (页面)   │  │  Router + Guard │              │
│  └────────┬────────┘  └────────┬──────┘              │
│           └────────┬───────────┘                      │
│                    ▼                                   │
│           Axios + Interceptors                         │
└─────────────────────┬─────────────────────────────────┘
                      │ RESTful API (/api/*)
                      ▼
┌───────────────────────────────────────────────────────┐
│              Backend (Node.js + Express)              │
│  ┌────────────────┐  ┌────────────────┐              │
│  │  JWT 认证中间件 │  │  权限校验中间件 │              │
│  └────────┬────────┘  └────────┬──────┘              │
│           └────────┬───────────┘                      │
│                    ▼                                   │
│     Business Routers (业务路由层)                      │
│                    │                                   │
│                    ▼                                   │
│          SQLite (官方唯一支持的数据库)                              │
└───────────────────────────────────────────────────────┘
```

---

## 目录结构

```
device_asset_system/
├── backend/                    # 后端项目
│   ├── src/
│   │   ├── routes/            # API 路由层
│   │   │   ├── auth.js        # 登录认证
│   │   │   ├── assets.js     # 资产 CRUD
│   │   │   ├── batch.js      # 批量操作
│   │   │   ├── business.js   # 业务统计
│   │   │   ├── docs.js       # Swagger 文档
│   │   │   ├── import.js     # 数据导入
│   │   │   ├── master.js     # 用户管理
│   │   │   ├── messages.js   # 消息中心
│   │   │   ├── monitoring.js # 系统监控
│   │   │   ├── permissions.js# 角色权限
│   │   │   ├── reports.js    # 报表中心
│   │   │   ├── settings.js   # 系统设置
│   │   │   └── warnings.js   # 预警通知
│   │   ├── db.js              # 数据库抽象
│   │   ├── dbManager.js       # 多数据库管理
│   │   ├── index.js           # 入口文件
│   │   ├── init.js            # 表结构初始化
│   │   ├── logger.js          # 日志工具
│   ├── data/                  # 数据存储
│   │   ├── asset.db           # SQLite 数据库文件
│   │   ├── db_config.json     # 数据库配置
│   ├── logs/                  # 日志文件
│   ├── uploads/               # 上传文件
│   ├── .env                   # 环境变量
│   ├── package.json
│   └── README.md
│
├── frontend/                   # 前端项目
│   ├── src/
│   │   ├── api/index.js       # API 请求封装
│   │   ├── components/        # 公共组件
│   │   │   └── WarningBanner.vue
│   │   ├── layouts/           # 布局组件
│   │   │   └── MainLayout.vue
│   │   ├── router/index.js    # 路由配置 + 权限守卫
│   │   ├── views/             # 页面视图
│   │   ├── App.vue
│   │   ├── main.js
│   │   ├── style.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
│
├── README.md                  # 本文件
└── LICENSE                    # 开源协议
```

---

## 快速开始

### 环境要求

- Node.js **≥ 18.0.0**
- npm ≥ 9.x 或 pnpm ≥ 8.x
- Windows 10+/macOS 12+/Ubuntu 20.04+

### 1. 克隆并安装

```bash
git clone https://github.com/Hermitweb/device-asset-system.git
cd device-asset-system

# 安装后端依赖
cd backend
npm install

# 安装前端依赖
cd ../frontend
npm install
```

### 2. 启动开发环境

#### 方式一：分开启动（推荐开发模式）

```bash
# 终端 1：启动后端
cd backend
npm run dev          # http://localhost:3000

# 终端 2：启动前端
cd frontend
npm run dev          # http://localhost:5173
```

#### 方式二：生产模式

```bash
# 构建前端
cd frontend
npm run build        # 产物输出到 frontend/dist/

# 生产模式启动后端 API（默认 http://localhost:3000）
cd ../backend
npm start
```

> ⚠️ 注意：后端仅提供 API 与 `/uploads` 静态文件，**不托管前端构建产物**。生产环境请使用 Nginx 托管 `frontend/dist/` 并反向代理 `/api`，完整配置见 [部署文档](docs/deployment.md)。

### 3. 登录系统

打开浏览器访问 `http://localhost:5173`，使用默认账号登录：

```
用户名：admin
密  码：admin123
```

---

## 部署流程

### Docker 部署（生产推荐）

创建 `docker-compose.yml`：

```yaml
version: '3.8'
services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - JWT_SECRET=your-secure-secret-key
    volumes:
      - ./backend/data:/app/data
      - ./backend/logs:/app/logs
      - ./backend/uploads:/app/uploads
    restart: unless-stopped
```

创建后端 `Dockerfile`：

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
EXPOSE 3000
CMD ["node", "src/index.js"]
```

启动：

```bash
docker compose up -d
```

### Nginx 生产部署

```nginx
server {
    listen 80;
    server_name assets.example.com;

    # API 反向代理
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # 前端静态资源
    location / {
        root /var/www/frontend/dist;
        index index.html;
        try_files $uri $uri/ /index.html;
    }
}
```

### PM2 进程管理

```bash
npm install -g pm2
pm2 start backend/src/index.js --name asset-system
pm2 save
pm2 startup systemd   # 开机自启
```

### 数据库迁移生产部署

1. 管理员登录后进入「系统设置 → 数据库连接」（连接信息持久化于 `backend/data/db_config.json`）
2. 选择数据库类型（生产推荐 **SQLite**，经过完整回归验证；MySQL 可选，MSSQL 存在部分语法限制详见[部署文档](docs/deployment.md)）
3. 填入连接信息
4. 点击「测试连接」→「应用并切换」
5. 在 SQLite 源库导出数据后，通过「数据导入」同步到新库

### 生产环境清单

- [ ] 修改默认 JWT_SECRET
- [ ] 使用 HTTPS + 有效证书
- [ ] 关闭调试模式（NODE_ENV=production）
- [ ] 配置日志清理策略（系统按天分文件、无自动清理，需外部计划任务，见部署文档）
- [ ] 定期备份数据库
- [ ] 配置防火墙仅开放 80/443 端口
- [ ] 设置强密码策略

---

## API 文档

启动后端后，访问 Swagger UI：

```
http://localhost:3000/api/docs/swagger
```

功能：
- 完整的 OpenAPI 3.0 规范
- 自动注入 JWT Token 调试
- 支持接口参数查看、请求发送、响应示例

### 核心 API 列表

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | `/api/auth/login` | 用户登录 | 公开 |
| GET | `/api/auth/me` | 当前用户 | 登录 |
| GET | `/api/assets` | 资产列表 | assets:view |
| POST | `/api/assets` | 新增资产 | assets:create |
| GET | `/api/assets/:id` | 资产详情 | assets:view |
| PUT | `/api/assets/:id` | 更新资产 | assets:update |
| DELETE | `/api/assets/:id` | 删除资产 | assets:delete |
| POST | `/api/assets/import` | Excel 导入 | assets:import |
| GET | `/api/reports/summary` | 报表汇总 | reports:view |
| GET | `/api/warnings/warnings` | 获取预警 | 登录 |
| POST | `/api/warnings/close` | 关闭预警 | 登录 |
| GET | `/api/permissions/roles` | 获取角色 | admin |
| PUT | `/api/permissions/roles/:key` | 修改角色 | admin |
| GET | `/api/monitoring/system` | 系统监控 | monitoring:view |
| GET | `/api/settings/config` | 系统配置 | admin |

### cURL 示例

```bash
# 登录获取 Token
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# 查询资产列表
curl http://localhost:3000/api/assets \
  -H "Authorization: Bearer <your_token>"

# 关闭单条预警
curl -X POST http://localhost:3000/api/warnings/close \
  -H "Authorization: Bearer <your_token>" \
  -H "Content-Type: application/json" \
  -d '{"warningKeys":["depreciation_1"]}'
```

---

## 默认账号

系统初始化后**仅创建一个**超级管理员账号：

| 用户名 | 密码 | 角色 | 权限范围 |
|--------|------|------|---------|
| `admin` | `admin123` | 系统管理员 | 全部权限 |

其他角色（资产管理员 / 操作员 / 查看者）账号由管理员登录后在「用户管理」中创建并分配角色，各角色权限矩阵见[项目信息文档](docs/project-info.md)。

⚠️ **生产环境务必修改默认密码**。系统初始化时使用 bcrypt cost=12 哈希存储默认口令 `admin123`，首次登录时会被强制要求修改密码（后端 `force_pwd_change` 标记 + 前端跳转）。

---

## 数据库切换

系统仅官方支持 **SQLite** 数据库（单文件、零配置、跨平台兼容、生产/开发/测试全场景）。其他数据库类型（MySQL/MSSQL/Access）为历史遗留实验性代码，不推荐用于生产环境。

### SQLite 优势

- ✅ **零配置**: 无需安装数据库服务器，单个 .db 文件存储所有数据
- ✅ **跨平台**: Windows/Linux/macOS 完全兼容
- ✅ **便携性强**: 可轻松备份、迁移、复制到任意设备
- ✅ **性能优秀**: 对于中等规模数据查询速度完全可接受

### 配置方式

首次启动时自动创建 `backend/data/asset.db` 文件，无需手动配置。如需备份恢复，请参考 [部署文档](docs/deployment.md)。

> ⚠️ **注意**: 系统设置页面中的“数据库连接”模块将不再提供其他数据库类型选项（已移除 MySQL/MSSQL/Access 支持）

### 数据库表结构

共 14 张业务表 + 系统配置表：

- `users` — 用户
- `departments` — 部门
- `categories` — 资产类别
- `suppliers` — 供应商
- `locations` — 存放地点
- `assets` — 资产主表
- `asset_transfers` — 调拨记录
- `asset_repairs` — 维修记录
- `asset_scraps` — 报废记录
- `inventory_tasks` / `inventory_items` — 盘点
- `operation_logs` — 操作日志
- `system_configs` — 系统配置
- `notifications` — 通知
- `asset_tags` — 资产标签

---

## 常见问题

### Q1: 启动时数据库错误？
检查 `backend/data/asset.db` 是否存在，以及当前用户是否有读写权限。首次启动会自动创建。

### Q2: 前端访问慢或空白？
确保后端已启动（`http://localhost:3000`），Vite 已完成依赖预构建（首次可能需要 30s-60s）。

### Q3: Excel 导入失败？
- 确认文件为 `.xlsx` 或 `.xls` 格式
- 必填字段：`资产编码`、`资产名称`
- 类别、部门等关联数据需先在系统中创建

### Q4: 预警通知如何关闭？
两种方式：
1. 仪表盘预警弹窗 → 单条关闭或全部关闭
2. 系统设置 → 预警设置 → 关闭「启用预警通知」

### Q5: 如何重置到初始状态？
```bash
cd backend
node -e "
import('./src/dbManager.js').then(({getCurrentDb}) => {
  import('./src/init.js').then(({initSchema}) => {
    const fs = require('fs');
    const path = require('path');
    const dbPath = path.join('data','asset.db');
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    // 重启后自动重建
  });
});
"
```
或直接删除 `backend/data/asset.db` 后重启。

### Q6: 忘记密码怎么办？
使用数据库重置：
```sql
UPDATE users SET password='admin123' WHERE username='admin';
```
（首次登录后立即修改）

---

## 开源声明

本项目基于 [MIT License](./LICENSE) 开源，可自由用于商业用途、修改、分发和私人使用。

### 第三方依赖声明

**后端：**

| 依赖 | 版本 | 许可协议 |
|------|------|---------|
| express | 4.x | MIT |
| better-sqlite3 | 11.x | MIT |
| mysql2 | 3.x | MIT |
| mssql | 11.x | MIT |
| mdb-reader | 2.x | MIT |
| jsonwebtoken | 9.x | MIT |
| bcryptjs | 2.x | MIT |
| multer | 1.x | MIT |
| cors | 2.x | MIT |
| helmet | 7.x | MIT |

**前端：**

| 依赖 | 版本 | 许可协议 |
|------|------|---------|
| vue | 3.x | MIT |
| vue-router | 4.x | MIT |
| element-plus | 2.x | MIT |
| axios | 1.x | MIT |
| echarts | 5.x | Apache-2.0 |
| exceljs | 4.x | MIT |
| @element-plus/icons-vue | 2.x | MIT |

### 使用限制

- 本项目可自由使用、复制、修改、合并、发布、分发
- 上述第三方依赖的许可协议仍受其原协议约束
- 商用使用请自行评估依赖合规性

---

## 贡献指南

欢迎贡献代码！请遵循以下步骤：

1. Fork 本仓库
2. 创建特性分支（`git checkout -b feature/amazing-feature`）
3. 提交改动（`git commit -m 'feat: add amazing feature'`）
4. 推送到分支（`git push origin feature/amazing-feature`）
5. 发起 Pull Request

### 代码规范

- 前端：遵循 Vue 3 `<script setup>` + Composition API
- 后端：ES Module 语法（ESM）
- 提交信息：采用 Conventional Commits 规范
  - `feat:` 新功能
  - `fix:` Bug 修复
  - `docs:` 文档
  - `refactor:` 重构
  - `chore:` 构建/工具

### 分支管理

- `main`：生产分支
- `develop`：开发分支
- `feature/*`：特性分支
- `hotfix/*`：紧急修复

---

## 技术支持

如有问题，请通过以下方式联系：

- 提交 Issue
- 发送邮件到维护者邮箱
- 查阅本项目文档和 Wiki

---

**设备资产管理系统** © 2026 — 构建更高效的设备资产管理
