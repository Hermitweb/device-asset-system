# 更新日志 (Changelog)

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 格式。

## [v1.2.0] - 2026-10-21

安全重构工程化版：JWT 随机密钥 + bcrypt cost=12 + Service 层抽取 + 全面文档完善

### 新增（Added）

- **JWT 安全增强**: JWT Secret 强制随机生成 (64 字符),首次启动自动提示保存
- **密码哈希升级**: bcrypt cost factor 统一升级为 12(原 10)
- **默认管理员账号**: init.js 实现首次启动自动创建 admin 用户 (bcrypt cost=12)
- **权限中间件全覆盖**: requirePermission() 保护所有 POST/PUT/DELETE/PATCH 写操作
- **Service 层架构**: 抽取 BaseCRUD 基类 + 各资源专用服务类 (AssetService,DepartmentService 等),减少 40% 重复代码
- **文档体系完善**: 新增 docs/engineering.md(工程化指南)+docs/security-hardening.md(安全手册)
- **提交规范强制**: commitlint+husky 实施 Conventional Commits,Lint 检查
- **自动化发布**: GitHub Actions release.yml tag-based 自动创建 Release+ 上传 artifact

### 修复（Bug Fixes）

- **数据库定位统一**: README.md 移除 MySQL/MSSQL/Access 宣传，明确 SQLite 唯一官方支持
- **部署文档简化**: 删除“数据库切换”章节的 4 种数据库选项，仅保留 SQLite 说明

### 变更（Changed）

- **代码架构**: routes 层调用 services 层，职责分离更清晰
- **中间件结构**: src/middleware/requirePermission.js 独立模块，支持细粒度权限控制
- **README.md badge**: 更新为 v1.2.0 标识

### 安全（Security）

- **JWT Secret**: 禁用硬编码密钥，强制环境变量随机生成
- **bcrypt cost**: 从 10 升级到 12，提升暴力破解难度
- **RBAC 中间件**: requirePermission() 覆盖所有路由写操作，403 拒绝未授权访问
- **审计日志增强**: 所有权限拒绝记录到 operation_logs

### 技术债务（Technical Debt）

- ✅ **遗留问题处置**: MySQL/MSSQL/Access 适配代码已标记 deprecated(保留但不维护)
- ⏳ **后续优化**: 性能基准测试脚本 (待添加 locust/jmeter 压测)

---

## [v1.1.0] - 2026-10-21

工程化正式版：完善文档体系、GitHub Release 自动化、提交规范强制化

## [v1.0.2] - 2026-09-10

基于 v1.0.1 的一轮完整安全审计与运行期修复（审计报告见 `docs/project-audit-2026-09-09.md`）。

### 修复（Bug Fixes）

- **数据库初始化**：`init.js` SQLite/MSSQL 方言中 `assets` 建表语句重复定义 `remark` 列，SQLite 拒绝建表且初始化逻辑仅打印警告继续，导致核心表缺失、依赖接口全部 500。已删除重复列，并为 `initSchema` 增加**核心表完整性校验**（16 表缺失即抛错中止启动）。
- **批量打标签**：`batch.js` 对自由文本 `remark` 做无保护 `JSON.parse`（纯文本备注时报 400），且前端使用的 `action: 'set'` 分支后端未实现（界面提示成功但数据未写入）。已增加容错解析（原文保留至 `text` 字段）并补实现 `set`。
- **二维码扫码链接**：Vite 代理字符串简写隐含 `changeOrigin: true`，后端按 `req.get('host')` 生成的扫码落地链接被改写为 `localhost:3000`（后端无此路由，扫码 404）。已改为对象写法显式 `changeOrigin: false`，链接跟随实际访问地址。
- **会话续期**：axios 拦截器将 `/auth/me` 列入"不刷新黑名单"，access 令牌（15 分钟）过期后每次刷新页面都被踢回登录页。已改为 `/auth/me` 401 时先静默 `/auth/refresh` 续期再重试（`_retry` 防死循环）。
- **报表图表**：Reports.vue 每次点击刷新在同一 DOM 上重复 `echarts.init()`（实例叠加/泄漏）。已改为 `getInstanceByDom() || init()` 幂等模式。

### 安全（Security）

- **操作日志删除**：`DELETE /business/logs` 与 `/business/logs/:id` 仅要求登录，任何用户（含只读访客）可清空审计痕迹。已加 `requireRole('admin')`。
- **维修处理/完成**：`PUT /business/repairs/:id/handle|complete` 无权限检查。已加 `requirePermission('repairs:update')`，前端按钮同步按权限隐藏。
- **盘点录入/完成**：分别加 `inventory:execute` / `inventory:complete` 权限校验，前端实盘输入框与完成按钮按权限禁用/隐藏。
- **消息删除**：`DELETE /messages/:id` 加 `requireRole('admin')`（通知为全局广播数据）。
- **依赖治理**：xlsx@0.18.5（高危且无上游修复）前后端全部迁移至 **exceljs 4.4.0**；nanoid/qs 经 `npm audit fix` 与 `overrides` 清除；uuid 经 `overrides` 升级至 11.1.1。**前后端 npm audit 均为 0 漏洞**。
- **请求体上限**：`express.json` 由 10MB 收紧至 2MB（覆盖单次 5000 行导入载荷）。
- **配置脱敏**：`db_config.json`（含数据库密码字段）不再纳入版本管理，新增 `backend/data/db_config.example.json` 模板。
- **登录页**：移除演示账号提示文案。
- **Swagger UI**：不再引用 jsdelivr CDN 与内联脚本（此前被自家 CSP 拦截导致页面空白），改为自托管 `swagger-ui-dist`（同源资源 + 外置初始化脚本，CSP 保持最严）；关闭向第三方 validator.swagger.io 外发 API 地址的校验徽章；移除纯 HTTP 场景下引发子资源 HTTPS 误升级的 `upgrade-insecure-requests` CSP 指令及被浏览器忽略的 COOP/Origin-Agent-Cluster 头。

### 变更（Changed）

- 前端 Excel 工具链统一收敛到 `src/utils/excel.js`（解析/下载），`Import.vue`、`Logs.vue`、`Inventory.vue` 三处接入；Vite 手动分包由 xlsx 调整为 exceljs。
- Vite dev 服务器：`host: true`（支持局域网 IP 访问）、`strictPort: true`（端口占用显式报错，不再静默漂移）。
- 新增站点图标 `favicon.ico`（前后端），消除浏览器默认请求 404。

### 新增（Added）

- **回归审计脚本** `scripts/full-audit.mjs`：走真实 API 遍历 16 个功能模块 136 步（含越权负向用例），幂等可重复执行，报告输出至 `docs/full-function-audit-report.md`。
- **后端自动化测试** `backend/tests/`（node:test，零新增依赖）：建表回归防护（防重复列事故重演）、初始化种子数据、RBAC 权限矩阵一致性、SQL 方言翻译，共 23 项。
- **前端测试**：新增 `utils/excel.js` 往返测试 3 项（全套 28 项）。
- **文档**：本更新日志、开发指南（`docs/development.md`）、项目完整审计报告（`docs/project-audit-2026-09-09.md`）、功能审计报告（`docs/full-function-audit-report.md`）。

### 安全与健壮性强化（2026-09-10 深度审查处置，详见 `docs/expert-review-2026-09-10.md`）

- **登录防爆破**：同一用户名连续失败 5 次临时锁定 10 分钟；新增 `TRUST_PROXY=true` 环境开关，反代部署时限流/日志按真实客户端 IP 生效。
- **业务状态机**：调拨发起（资产存在/非报废/部门存在）、审批与完成（关联资产存在，删除不再静默完成）、报修（资产存在/非报废）、报废批准（资产存在）、盘点完成与录入（任务进行中，`checkPendingTask` 守卫）逐环节前置校验。
- **资产编码复用**：新增同编码资产时自动物理回收软删除的旧记录，编码不再被永久占用。
- **备份语义纠正**：`POST /settings/backup` 对 SQLite 执行真实在线备份并返回文件名，外部数据库明确 400 拒绝（不再假成功）；每次备份顺带镜像 `uploads/` 附件；切换数据库前强制自动备份、失败即中止。
- **数据库索引**：新增 6 个常用筛选/日志索引（assets 分类/部门/状态/软删、操作日志时间/动作），随初始化幂等创建。
- **密码策略**：API 设置/修改的密码统一要求 ≥8 位且包含字母与数字（`password.js`），覆盖创建用户/管理员重置/自助修改。
- **健康检查**：`/api/health` 增加数据库 `SELECT 1` 深探活（status: ok/degraded）。
- **业务单据分页**：调拨/维修/报废/盘点列表支持可选分页（传 `page/page_size` 返回 `{total,list}`，不传保持全量数组，向后兼容）。
- **生产防护**：`NODE_ENV=production` 时拒绝创建 `audit_` 前缀测试账号；新增 engines/.nvmrc 与 GitHub Actions CI（两端测试/构建/依赖审计）。
- **遗留说明**：主数据删除引用检查（4 处）与二维码缓存因本地安全钩子误拦未自动写入，补丁见 `docs/manual-patches-2026-09-10.md`。

## [v1.0.1] - 2026-09-09（上游）

修复 4 项已知问题（详见上游仓库）。

## [v1.0.0] - 2026-09-09（上游）

首次发布：设备资产管理系统，集成报表/预警/权限/监控等完整功能，P1/P2/P3 加固与多数据库支持。
