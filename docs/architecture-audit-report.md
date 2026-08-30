# 设备资产管理系统 — 架构与代码质量审计报告

**执行摘要**：架构评级 **C-（"生产就绪"不成立）**。最关键三项担忧：① 硬编码 JWT 密钥 + 明文默认账号 admin/admin123（Critical 安全）；② 宣称支持 4 种数据库，但路由层全部使用 SQLite 专属 API，非 SQLite 场景实际不可用（High 架构缺陷）；③ 细粒度权限仅前端校验、后端几乎不鉴权，任意登录用户可越权（High 越权）。

## 详细发现

**F-01 硬编码 JWT 密钥（Critical / 安全 / backend/src/routes/auth.js:8）**
`JWT_SECRET = process.env.JWT_SECRET || 'device-asset-system-secret-key-2026-change-in-production'`。未配置 .env 时攻击者可用固定密钥伪造任意身份令牌，`index.js` 也未强制校验缺失。
建议：生产必须强制强随机密钥，缺失即启动失败；提供 `.env.example` 并纳入 `.gitignore`。

**F-02 明文默认账号且多处硬编码（Critical / 安全 / backend/src/init.js:478-479, index.js:154, frontend/src/views/Login.vue:18-20,58-61）**
`initSchema` 以明文插入 `admin/admin123`（`password` 未哈希，仅 `auth.js:31` 明文比对兜底）；启动日志打印凭据；登录页展示并预填该账号。
建议：首次登录强制改密；密码必须 bcrypt 哈希（复用 `migrate-passwords.js` 或 init 时哈希）；移除 UI/日志凭据回显。

**F-03 多数据库抽象未真正实现（High / 架构 / backend/src/dbManager.js:200-293, index.js:54, routes/assets.js:33,134, business.js:38,158）**
路由统一用 SQLite 专属 API：`db.prepare().get()/.all()/.run()` 返回行对象 / `{lastInsertRowid,changes}`、`datetime('now','localtime')`、`ON CONFLICT`、`transaction()`。但 `SyncPreparedStatement` 对 mysql/mssql 的 `.get()/.run()` 直接返回 `mysqlQuery` 的 rows 数组，导致 `info.lastInsertRowid`、`result.changes` 为 undefined、`.get().c` 为 undefined（计数/主键返回错误甚至崩溃）；`transaction()` 在非 SQLite 退化为无事务直接执行（`dbManager.js:280`）。`index.js:54` 调 `initSchema(db)` 不传 `dbType`，始终下发 SQLite DDL，MySQL/MSSQL 启动即建表失败。Access 适配器用正则解析 WHERE 且忽略 `params`、仅支持 AND 简单条件（`dbManager.js:83-104`），复杂查询静默误判。
建议：统一返回契约（封装 `insertId`/`affectedRows`/`row`）；采用 Knex 或显式方言层；`datetime` 改参数化时间；修复 `initSchema` 传参。

**F-04 后端越权（High / 安全 / backend/src/routes/permissions.js:124,139, assets.js:10, master.js:79）**
`permissions.js` 定义了完整权限模型与 `hasPermission`，前端 `router/index.js` 也用 `meta.permission` 守卫，但 `requireRole` 仅挂在 2 个权限路由；assets/business/master/import/batch 等仅 `auth`（已登录即可）。非 admin 用户可 `POST /api/master/users`（含 `role`）、`DELETE /api/assets/:id`、`POST /api/settings/reset-password`。
建议：实现 `requirePermission(perm)` 中间件挂到对应路由；至少写操作加 `requireRole('admin')`。

**F-05 未鉴权端点（Medium / 安全 / backend/src/routes/settings.js:118, docs.js:132,136,179）**
`GET /api/settings/config` 无 `auth`（与下方 `put` 不对称）；`/api/docs/swagger`、`/openapi.json`、`/` 重定向均公开，暴露完整 API 面与系统名/Logo。
建议：文档与 config 端点加 `auth`；生产可关闭 Swagger。

**F-06 胖路由与大量重复（High / 可维护性 / master.js, assets.js, business.js）**
14 个路由文件业务逻辑直接堆叠，无 service/controller 层；`master.js` 的 categories/suppliers/locations 三段近乎复制；分页/鉴权/`logOperation` 样板反复出现。
建议：抽取 `crudService(table)`、统一分页与权限中间件，路由仅做编排。

**F-07 重复路由与死代码（Medium / 代码质量 / settings.js:132,260,248; components/HelloWorld.vue; migrate-passwords.js）**
`router.put('/config')` 定义两次（后者不可达）；`formatSize` 在 `settings.js:248` 与 `dbManager.js:609` 重复；`HelloWorld.vue` 无引用；`migrate-passwords.js` 一次性脚本且自建连接绕过代理。
建议：删除重复/死代码；迁移脚本移入 scripts 并文档化。

**F-08 无状态管理（Medium / 可维护性 / frontend/src/stores/ 空, router/index.js:44, Login.vue:75-82）**
前端 `stores/` 为空，鉴权态依赖 `localStorage` + 各组件独立 fetch + `checkPermission`；token 存 localStorage 易遭 XSS 窃取；权限变更不响应。
建议：引入 Pinia 管理 user/permissions，token 短期化并考虑 httpOnly Cookie。

**F-09 魔法字符串（Medium / 代码质量 / business.js:38, assets.js:109, docs.js:30）**
状态字面量 `'in_use'/'idle'/'repair'/'scrapped'` 等多处散落，且与 `openApiSpec` 枚举（`in_stock`/`maintenance`）不一致；默认 `page_size=20`。
建议：抽取常量/枚举，前后端对齐状态码。

**F-10 其它（Low）**：`index.js:78` 静态托管 uploads 无鉴权、`index.js:67` 开发态 CORS 放行任意源；`auth/me` 每次实时解析权限 JSON。

## 整改路线图（按优先级）
1. **P0 安全**：F-01 强制 JWT 密钥；F-02 默认账号哈希+改密；F-04 补后端权限中间件。
2. **P1 架构**：F-03 修复多库契约与 `initSchema` 方言；F-05 关闭未鉴权端点。
3. **P2 质量**：F-06/F-07 抽取 service、去重/删死代码；F-09 常量化。
4. **P3 体验**：F-08 引入 Pinia；F-10 收紧静态资源/CORS。

## 做得好的地方
- 所有用户输入值均采用参数化查询（`?`），未发现有值拼接型 SQL 注入；批处理 `IN (?)` 用占位符数组（`batch.js:25`）安全。
- 具备集中式错误与 404 中间件（`index.js:114-146`）、登录与全局限流（`index.js:80`、`auth.js:12`）。
- 启用 better-sqlite3 的 `foreign_keys`/`WAL`；普通用户密码 bcrypt 哈希。
- 前端统一用 Vue3 `<script setup>` + 路由懒加载 + 集中 axios 拦截器（`api/index.js`），结构清晰。

**IS_PASS: 审计完成** — 共发现 10 类问题（Critical×2、High×3、Medium×4、Low×1）。整体结论：功能闭环、前端工程规范较好，但**安全硬编码凭据与"多数据库"虚标**构成上线阻塞项，"生产就绪"自评不成立；建议按路线图先修 P0 安全项再评估发布。
