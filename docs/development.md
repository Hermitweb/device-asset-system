# 开发指南 (Development Guide)

面向本项目的日常开发、测试与调试。环境搭建与生产部署请分别阅读 [README](../README.md#快速开始) 与[部署文档](deployment.md)。

## 目录

- [开发环境与常用命令](#开发环境与常用命令)
- [目录结构](#目录结构)
- [测试账号](#测试账号)
- [测试体系](#测试体系)
- [回归审计脚本](#回归审计脚本)
- [代码约定](#代码约定)
- [已知坑与调试经验](#已知坑与调试经验)

## 开发环境与常用命令

环境要求：Node.js ≥ 18（实测 v24）、npm ≥ 9。

```bash
# 后端（http://localhost:3000，node --watch 热重启）
cd backend && npm run dev

# 前端（http://localhost:5173，Vite HMR；host:true 已配置，局域网 IP 可访问）
cd frontend && npm run dev

# 后端单元测试（node:test，23 项）
cd backend && npm test

# 前端单元测试（vitest，28 项）
cd frontend && npm test

# 前端生产构建
cd frontend && npm run build

# 全功能回归审计（需后端运行中，根目录执行；详见下文）
node scripts/full-audit.mjs
```

环境变量：复制 `backend/.env.example` 为 `backend/.env`（开发模式未设置 `JWT_SECRET` 时使用一次性随机密钥，重启即失效）。

## 目录结构

```
backend/
  src/
    index.js          # Express 入口：中间件顺序、路由挂载、CSP/安全头
    init.js           # 建表 DDL（sqlite/mysql/mssql 三方言）+ 初始化种子数据 + 表完整性校验
    db.js / dbManager.js  # 惰性 DB 代理 / 多数据库适配与配置
    rbac.js           # 权限模型：DEFAULT_ROLES + ALL_PERMISSIONS + 自定义角色覆盖
    sqlDialect.js     # SQLite 方言 → MySQL/MSSQL 翻译（纯函数，已单测）
    routes/           # 按模块拆分的路由（assets/business/master/settings/...）
  tests/              # node:test 单元测试
  data/               # SQLite 库文件与 db_config.json（不入库，模板见 db_config.example.json）
  public/             # swagger-init.js、favicon
frontend/
  src/
    api/index.js      # axios 实例：HttpOnly Cookie 会话 + 401 静默刷新拦截器
    stores/auth.js    # 会话态与权限判定（hasPermission）
    utils/excel.js    # Excel 解析/下载统一封装（exceljs）
    views/            # 各页面
scripts/
  full-audit.mjs      # 全功能回归审计脚本（勿移入 backend/，见"已知坑"）
docs/
```

## 测试账号

数据库初始化后除 `admin` 外，可运行审计脚本自动创建以下测试账号（密码均已符合复杂度要求）：

| 账号 | 密码 | 角色 | 用途 |
|------|------|------|------|
| `admin` | `admin123`（首登强制改密） | 系统管理员 | 全部权限 |
| `audit_mgr` | `Audit@2026` | manager（资产管理员） | 唯一可处理/完成维修、完成盘点的非管理员角色 |
| `audit_op` | `Audit@2026b` | operator（操作员） | 可创建业务单据，不可审批/处理 |
| `audit_view` | `Reset@2026` | viewer（查看者） | 只读，用于越权负向用例 |

测试数据命名约定：资产 `ZC-AUD-*`（业务）/ `ZC-IMP-*`（导入）/ `ZC-AUD-W*`（预警触发），基础数据以「测试-」开头，便于识别与清理。

## 测试体系

| 层级 | 工具 | 内容 | 命令 |
|------|------|------|------|
| 后端单元 | node:test（零依赖） | 建表回归防护（防重复列事故）、种子数据、RBAC 一致性、SQL 方言翻译 | `cd backend && npm test` |
| 前端单元 | vitest | 会话 store、路由守卫、Excel 解析往返 | `cd frontend && npm test` |
| 全功能回归 | 自研审计脚本 | 136 步真实 API 遍历 16 模块，含越权 403 负向用例 | `node scripts/full-audit.mjs` |

**约定**：改动后端后，跑 `npm test`（后端）+ `node scripts/full-audit.mjs`（根目录）再交付。

## 回归审计脚本

`scripts/full-audit.mjs` 的设计要点：

- **幂等**：按编码/名称查找复用已有测试数据，可反复执行；业务单据每轮新增（覆盖 pending/approved/completed 状态样例）。
- **走真实 API**：所有操作经 HTTP 接口执行，`operation_logs`/`security_logs` 由后端自动留痕。
- **负向用例**：验证 viewer/operator 的越权访问返回 403。
- **破坏性接口刻意不执行**：日志删除/清空（会销毁审计痕迹）、`db-config/apply`（切换数据库需重启）。
- 结果写入 `docs/full-function-audit-report.md`，失败项会在控制台汇总输出。

## 代码约定

- **权限**：新增受控接口必须挂 `auth` + `requirePermission('资源:动作')` 或 `requireRole('admin')`；前端按钮用 `authStore.hasPermission()` 同步控制；新权限键需同时登记进 `rbac.js` 的 `ALL_PERMISSIONS` 与相关 `DEFAULT_ROLES`（单测会校验一致性）。
- **SQL**：一律参数化（`?` 占位符）；动态片段仅允许来自代码内硬编码白名单，禁止拼接用户输入。
- **前端令牌**：仅 HttpOnly Cookie，禁止引入 localStorage 存令牌。
- **Excel**：读写统一走 `utils/excel.js`（前端）与 `exceljs`（后端），导出保留公式注入防护（`= + - @` 前缀转义）。
- **CSP**：后端页面禁止引用外网 CDN 与内联脚本（`script-src 'self'`）；CSP 关键字（`'unsafe-inline'` 等）必须带内层单引号。

## 已知坑与调试经验

以下均为本项目实战踩过的坑，排查时优先对照：

1. **后端热重启窗口**：`node --watch` 会在改动 `backend/src` 后重启服务，期间（1~3 秒）接口返回 502/无响应。前端若恰在操作会看到一批 502——等一下刷新即可。
2. **Vite 依赖预构建过期**：更换依赖/改 `vite.config.js` 后，运行中的 dev 服务器会对新依赖报 `504 Outdated Optimize Dep`。修复：停服 → 删 `frontend/node_modules/.vite` → 重启。
3. **Windows 僵尸进程**：停掉 npm 后台任务可能遗留 node 子进程占住 5173/3000。`strictPort: true` 下新实例会直接报错；清理用 `netstat -ano | grep :5173` 找 PID 后 `taskkill //F //PID <pid>`。
4. **代理 Host 透传**：`/api` 代理必须保持 `changeOrigin: false`，后端二维码、Swagger 等依赖真实 `Host` 头。
5. **CSP 与局域网访问**：不要在 CSP 中启用 `upgrade-insecure-requests`——localhost 被豁免而局域网 IP 不会，会导致后者子资源被强制升级 https 而全部 `ERR_SSL_PROTOCOL_ERROR`。
6. **接口 500 排查顺序**：先看后端 stdout/`backend/logs/`，再查 SQLite 数据完整性（历史上有过建表静默失败导致缺表的事故，现已有启动校验兜底）。
7. **内嵌浏览器控制台噪音**：`VM:xxx ... reportAllChanges ... startTime` 与 `runtime.lastError` 报错来自 ZCode 内嵌浏览器外壳的注入脚本（已验证字符串不存在于本项目与依赖树），与项目无关，可忽略。
