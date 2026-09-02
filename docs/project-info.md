# 设备资产管理系统 项目信息文档

![License](https://img.shields.io/badge/License-MIT-green.svg)
![Node.js](https://img.shields.io/badge/Node.js-≥18-green.svg)
![Vue](https://img.shields.io/badge/Vue-3.x-4FC08D.svg)
![Express](https://img.shields.io/badge/Express-4.x-444444.svg)
![Vite](https://img.shields.io/badge/Vite-8.x-646CFF.svg)
![Element Plus](https://img.shields.io/badge/Element_Plus-2.x-409EFF.svg)
![SQLite](https://img.shields.io/badge/SQLite-默认数据库-003B57.svg)

> **当前版本：v1.0.0**（2026-09）　|　协议：MIT　|　仓库：https://github.com/Hermitweb/device-asset-system

---

## 1. 项目简介与定位

设备资产管理系统（Device Asset Management System）是一个基于 **Vue 3 + Node.js** 的全栈、开箱即用的固定资产管理平台，覆盖资产**全生命周期**：入库登记 → 领用/调拨 → 维修 → 盘点 → 报废处置。

面向场景：企事业单位、工厂、学校等需要精细化固定资产台账、审批流转与统计报表的组织。

产品形态：

- **前后端分离**：前端 SPA（Vue 3 + Vite），后端 RESTful API（Express 4，ESM）；
- **零外部依赖部署**：默认使用 SQLite 单文件数据库，单机一条命令即可运行；另内置 MySQL / SQL Server 方言翻译层与 Access 只读适配；
- **生产就绪的安全基线**：完成 P0-P3 四轮安全加固（详见第 6 节）。

## 2. 核心亮点

| 亮点 | 说明 |
|------|------|
| 全生命周期闭环 | 登记领用、调拨/维修/报废三类审批单据 + 状态机校验，杜绝重复审批与非法流转 |
| 细粒度 RBAC | 4 大组 33 项权限点、4 个内置角色、支持自定义角色，后端接口级鉴权 + 前端动态菜单双保险 |
| HttpOnly Cookie 认证 | 访问令牌（15 分钟）+ 刷新令牌（7 天）全部置于 HttpOnly Cookie，前端 JS 永不接触令牌，登出走黑名单即时失效 |
| 多数据库适配层 | SQL 方言翻译层纯函数设计，SQLite 完整回归；MySQL/MSSQL 实验性支持；Access 历史数据一键导入 |
| Excel 双向通道 | 导入（模板下载、预览校验、错误定位、最多 5000 条/次）与导出（17 字段自选、流式生成、公式注入防护） |
| 预警中心 | 折旧到期（高/中）、维修/报废/调拨超时、资产闲置五类规则，分级别展示、可单条/全部关闭 |
| 定时备份 | 每日 02:00 SQLite 在线备份（WAL 安全），默认保留 14 份自动轮转 |
| 可观测性 | `/api/health` 存活探针、`/api/metrics` 运行指标（管理员）、按天分类的运行日志、安全审计日志 |
| 轻量首屏 | Element Plus 按需引入 + echarts/xlsx 独立分包，首屏从 1.45MB 优化至约 276KB |

## 3. 功能模块总览

以下模块清单与前端 `frontend/src/views/` 一一对应（菜单位置以系统左侧导航为准）。

| 模块 | 菜单位置 | 功能概述 |
|------|---------|---------|
| 仪表盘 | 仪表盘 | 资产总数/总值/正常/闲置四指标卡，类别与部门分布表、最近资产列表；顶部挂载预警横幅（预警中心入口） |
| 资产管理 | 资产管理 | 资产台账：关键字/类别/部门/状态组合筛选、分页；新增（编码留空自动生成）、编辑、详情（含二维码与打印标签）、软删除；批量改状态/改部门/打标签/删除；导出字段自选的 Excel 清单 |
| 数据导入 | 数据导入 | Excel 批量导入：模板下载、前端预览与行级校验、错误定位（第 N 行原因）、导入结果统计与历史记录 |
| 调拨管理 | 调拨管理 | 部门间资产调拨申请 → 管理员审批 → 完成后自动变更资产归属；状态机：待审批 → 已审批 → 已完成 |
| 维修管理 | 维修管理 | 报修申请 → 处理（登记处理人/费用/备注）→ 完成（资产自动恢复"正常使用"）；状态机：待处理 → 处理中 → 已完成 |
| 报废管理 | 报废管理 | 报废申请 → 管理员审批（通过即资产标记"已报废"）；状态机：待审批 → 已审批 |
| 盘点管理 | 盘点管理 | 盘点任务创建（全量快照）、扫码/批量扫码（支持 txt/csv 导入编码）、扫码历史、差异标记与站内通知、完成后导出差异报告 Excel |
| 基础数据 | 基础数据 | 资产类别（含折旧年限）、部门、供应商、存放地点四类主数据的增删改查 |
| 用户管理 | 用户管理 | 用户增删改查、角色分配、密码重置（内置保护：不可删除 admin） |
| 角色权限 | 角色权限（仅管理员） | 按权限组勾选配置角色、新建/删除自定义角色，实时生效 |
| 统计报表 | 统计报表 | 综合概览（状态/类别/部门/月度趋势/价值分析五类图表）+ 自定义报表（按状态/类别/部门分组 + 状态过滤） |
| 操作日志 | 操作日志 | 全量操作审计：按类型/关键字/日期检索、Excel 导出、单条删除与清空 |
| 系统监控 | 系统监控 | CPU/内存/运行时长、数据库与各表行数、运行配置、在线日志查看（30 秒自动刷新） |
| 系统设置 | 系统设置（仅管理员） | 个人资料、修改密码、系统名称/Logo、预警开关、数据库连接（测试/切换/结构修复/初始化）、按用户 ID 重置密码 |
| API 文档 | API 文档（仅管理员） | 内嵌 Swagger UI 在线接口调试（`/api/docs/swagger`，需登录） |

## 4. 角色与权限体系

权限模型定义于 `backend/src/rbac.js`：权限点采用 `资源:动作` 命名（如 `assets:create`），共 **4 组 33 项**；`admin` 角色固定持有通配权限 `*`。角色权限可在「角色权限」页在线调整，自定义配置持久化于 `system_configs` 表并与默认值合并。

### 内置角色

| 角色 key | 名称 | 定位 |
|----------|------|------|
| `admin` | 系统管理员 | 全部权限（`*`），含用户/角色/设置/日志/监控等系统管理面 |
| `manager` | 资产管理员 | 资产全生命周期业务全权限（26 项） |
| `operator` | 操作员 | 资产登记与三类业务单据的创建、盘点执行（11 项） |
| `viewer` | 查看者 | 只读浏览权限，但可发起盘点（10 项） |

### 权限矩阵（✔ = 拥有）

| 权限点 | 说明 | admin | manager | operator | viewer |
|--------|------|:----:|:-------:|:--------:|:------:|
| assets:view | 查看资产 | ✔ | ✔ | ✔ | ✔ |
| assets:create | 新增资产 | ✔ | ✔ | ✔ | — |
| assets:update | 修改资产 | ✔ | ✔ | ✔ | — |
| assets:delete | 删除资产 | ✔ | ✔ | — | — |
| assets:import | 导入资产 | ✔ | ✔ | — | — |
| assets:export | 导出资产 | ✔ | ✔ | — | — |
| assets:batch | 批量操作 | ✔ | ✔ | — | — |
| categories:view | 查看类别 | ✔ | ✔ | — | ✔ |
| categories:manage | 管理类别 | ✔ | ✔ | — | — |
| departments:view | 查看部门 | ✔ | ✔ | — | ✔ |
| departments:manage | 管理部门 | ✔ | ✔ | — | — |
| suppliers:view | 查看供应商 | ✔ | ✔ | — | ✔ |
| suppliers:manage | 管理供应商 | ✔ | ✔ | — | — |
| locations:view | 查看地点 | ✔ | ✔ | — | ✔ |
| locations:manage | 管理地点 | ✔ | ✔ | — | — |
| transfers:view | 查看调拨 | ✔ | ✔ | ✔ | ✔ |
| transfers:create | 创建调拨 | ✔ | ✔ | ✔ | — |
| repairs:view | 查看维修 | ✔ | ✔ | ✔ | ✔ |
| repairs:create | 创建维修 | ✔ | ✔ | ✔ | — |
| repairs:update | 更新维修 | ✔ | ✔ | — | — |
| scraps:view | 查看报废 | ✔ | ✔ | ✔ | ✔ |
| scraps:create | 创建报废 | ✔ | ✔ | — | — |
| inventory:create | 创建盘点 | ✔ | ✔ | ✔ | ✔ |
| inventory:execute | 执行盘点 | ✔ | ✔ | ✔ | — |
| inventory:complete | 完成盘点 | ✔ | ✔ | — | — |
| reports:view | 查看报表 | ✔ | ✔ | ✔ | ✔ |
| reports:export | 导出报表 | ✔ | ✔ | — | — |
| users:view | 查看用户 | ✔ | ✔ | — | — |
| users:manage | 管理用户 | ✔ | — | — | — |
| settings:view | 查看设置 | ✔ | — | — | — |
| settings:manage | 管理设置 | ✔ | — | — | — |
| logs:view | 查看日志 | ✔ | — | — | — |
| monitoring:view | 查看监控 | ✔ | — | — | — |

**鉴权执行层次**：

1. **后端接口级**：写操作挂载 `requirePermission(...)` 或 `requireRole('admin')` 中间件（如资产增删改、批量操作、导入导出、主数据管理、调拨/报废审批、用户管理、角色配置），未授权返回 403 并写入安全审计日志；
2. **前端路由级**：`router.beforeEach` 按 `meta.permission` / `meta.requiresAdmin` 守卫，菜单项亦按权限动态渲染。

## 5. 技术架构概览

```mermaid
graph TB
    subgraph Client["浏览器"]
        UI["Vue 3 SPA（Element Plus 按需引入）"]
    end

    subgraph Frontend["前端工程 frontend/（Vite 8 构建）"]
        Router["Vue Router 4<br/>（history 模式 + 权限守卫）"]
        Store["Pinia<br/>（内存态会话/权限）"]
        API["Axios 实例<br/>（401 静默刷新重试）"]
    end

    subgraph Backend["后端工程 backend/（Express 4 ESM）"]
        MW["helmet + CSP ｜ CORS 白名单 ｜ 限流 ｜ Cookie 解析"]
        AUTH["JWT 认证中间件<br/>（HttpOnly Cookie + 黑名单）"]
        RBAC["requirePermission<br/>（rbac.js 权限解析）"]
        BIZ["业务路由层<br/>assets / business / batch / import<br/>reports / warnings / monitoring<br/>permissions / settings / master / docs"]
        SVC["基础设施<br/>init.js 建表 ｜ backup.js 定时备份<br/>audit.js 安全审计 ｜ logger.js"]
    end

    subgraph Data["数据层"]
        SQLite[("SQLite（默认，WAL 模式）")]
        MySQL[("MySQL（实验性）")]
        MSSQL[("SQL Server（实验性）")]
        ACCESS[("Access（只读）")]
    end

    UI --> Router --> API
    API -- "REST /api/*（Cookie 携带凭证）" --> MW
    MW --> AUTH --> RBAC --> BIZ
    BIZ --> SVC
    BIZ -- "dbManager.js 同步适配器" --> SQLite
    BIZ -- "sqlDialect.js 方言翻译" --> MySQL
    BIZ -- "sqlDialect.js 方言翻译" --> MSSQL
    BIZ -- "mdb-reader" --> ACCESS
```

### 目录结构（关键部分）

```
device_asset_system/
├── backend/
│   ├── src/
│   │   ├── index.js            # 应用入口：中间件装配、路由挂载、健康/指标端点
│   │   ├── init.js             # 多方言 DDL + 默认数据 + 默认管理员
│   │   ├── db.js / dbManager.js# 数据库代理与多数据库同步适配器
│   │   ├── sqlDialect.js       # SQLite → MySQL/MSSQL 方言翻译（纯函数）
│   │   ├── rbac.js             # 权限模型：DEFAULT_ROLES / ALL_PERMISSIONS
│   │   ├── auth.js(routes/)    # 登录/刷新/登出、JWT、令牌黑名单
│   │   ├── backup.js           # 每日 02:00 定时备份
│   │   ├── audit.js            # 安全审计事件写入
│   │   └── routes/             # 14 个业务路由模块
│   ├── data/                   # asset.db、db_config.json
│   ├── backups/  logs/  uploads/
│   └── .env / .env.example
├── frontend/
│   ├── src/
│   │   ├── views/              # 21 个页面视图（见第 3 节模块清单）
│   │   ├── layouts/MainLayout.vue  # 侧边菜单 + 顶栏布局
│   │   ├── router/index.js     # 路由表 + 全局权限守卫
│   │   ├── stores/auth.js      # Pinia 会话（不落地令牌）
│   │   ├── api/index.js        # Axios 封装 + 401 刷新拦截器
│   │   └── components/WarningBanner.vue
│   └── vite.config.js          # 按需引入 / 分包 / 开发代理
├── docs/                       # 部署文档、项目信息、用户手册
├── README.md  LICENSE
```

## 6. 安全设计（P0-P3 加固）

| 领域 | 措施（对应代码） |
|------|------------------|
| 认证 | JWT 密钥必须来自环境变量，生产缺失**拒绝启动**；访问令牌 15m + 刷新令牌 7d，均置于 HttpOnly + SameSite=Lax Cookie（生产附加 Secure）；登出/密码修改将令牌 jti 写入 `token_blacklist` 即时失效 |
| 口令策略 | 全部口令 bcrypt 哈希存储（拒绝明文比对回退）；默认 admin 口令哈希落库并标记 `force_pwd_change`，首次登录强制改密；新密码最短 6 位 |
| 授权 | 33 项细粒度权限接口级校验；调拨/报废审批、用户管理、角色配置等敏感操作限定 admin |
| HTTP 防护 | helmet 安全响应头 + 严格 CSP（script-src 'self'、style-src 'self' 'unsafe-inline'、frame-ancestors 'none'）；`/uploads` 静态资源登录后可见 |
| 限流 | 全局 `/api` 300 次/分钟可调；登录 20 次/15 分钟（防爆破） |
| 审计 | `operation_logs` 业务操作日志 + `security_logs` 安全事件（登录成败、令牌无效、越权、敏感操作），索引加速查询 |
| 数据安全 | 资产/用户软删除（`deleted_at`）；Excel 导出公式注入防护（`=+-@` 前缀转义）；Logo 上传禁 SVG（防存储型 XSS）；参数化查询杜绝 SQL 注入 |
| 业务完整性 | 调拨/维修/报废单据状态机校验，重复或乱序审批返回 400 |
| 容灾 | 每日 02:00 自动备份保留 14 份；`uncaughtException` / `unhandledRejection` 捕获不崩溃；SIGTERM/SIGINT 优雅停机 |

## 7. 版本信息

| 项目 | 内容 |
|------|------|
| 版本号 | v1.0.0 |
| 发布时间 | 2026-09 |
| 代码基线 | commit `e8d604a`（P1/P2/P3 加固与多数据库支持）← `7356f63`（初始完整功能集成） |

**v1.0.0 要点（CHANGELOG 摘要）**：

- 首个正式发布版本：资产/调拨/维修/报废/盘点/报表/预警/权限/监控完整功能闭环；
- 安全加固（P0-P3）：HttpOnly Cookie 认证体系、接口级 RBAC、helmet+CSP、安全审计日志、登录限流、软删除、单据状态机、定时备份、健康检查与指标端点；
- 多数据库支持：SQL 方言翻译层（MySQL/MSSQL 实验性）、Access 只读与一键导入 SQLite；
- 前端工程优化：Pinia 状态管理、Element Plus 按需引入、echarts/xlsx 独立分包（首屏 1.45MB → 约 276KB）；
- 质量验证：206 项自动化断言全部通过（含前端 25 项 Vitest 单元测试，可本地 `npm test` 复跑）。

## 8. 生态信息

- **开源协议**：MIT License（Copyright (c) 2026 设备资产管理系统）——可自由用于商业用途、修改、分发；
- **代码仓库**：https://github.com/Hermitweb/device-asset-system
- **问题反馈**：GitHub Issues

### 技术栈清单

| 层 | 组件 | 版本 |
|----|------|------|
| 前端框架 | Vue（Composition API + `<script setup>`） | ^3.5 |
| 构建 | Vite / Vitest | ^8.0 / ^4.1 |
| UI | Element Plus + @element-plus/icons-vue | ^2.14 |
| 状态/路由 | Pinia / Vue Router | ^4.0 / ^4.6 |
| 可视化 | ECharts | ^6.1 |
| HTTP | Axios | ^1.17 |
| 表格 | SheetJS（xlsx） | ^0.18 |
| 后端框架 | Express（ESM） | ^4.19 |
| 数据库驱动 | better-sqlite3 ^11.1 / mysql2 ^3.22 / mssql ^12.5 / mdb-reader ^3.2 | |
| 认证加密 | jsonwebtoken ^9.0 / bcryptjs ^2.4 | |
| 安全 | helmet ^8.3 / express-rate-limit ^8.5 | |
| 其他 | dotenv / multer / nanoid / qrcode / express-validator | |

### 相关文档

- 部署指南：[deployment.md](./deployment.md)
- 用户使用手册：[user-guide.md](./user-guide.md)

---

*设备资产管理系统 © 2026，MIT License。*
