# 控制面板只读/禁用项 · 终审清单

> 日期：2026-11-18（第 7 轮更新：前后端 admin 硬编码统一为可配置超级角色 isSuper）此文件为**全站全量代码扫描**后的终审结果，用于确认"所有只读项均已可编辑/可操作"。
> 扫描范围：控制面板 8 页 + 业务页面（Assets/Import/Inventory）+ 全部组件 + 路由守卫 + 权限中间件，即 `frontend/src` 与 `backend/src` 全目录。
> 判定标准：①全站 `:disabled`、`disabled=`、`:readonly`、`readonly=` 模板属性数量必须为 **0**；②所有角色/管理员判断必须来自可配置的超级角色键（`security.superRole`），不允许源码硬编码。

## 一、扫描结果（当前代码）

| 页面 | disabled / readonly 数量 | 结论 |
|---|---|---|
| SystemSettings.vue | **0** | 全部可编辑（含个人资料 18 处冗余 `!isAdmin` 已清除） |
| Monitoring.vue | **0** | 三卡片指标均为就地输入框 + 保存 |
| Permissions.vue | **0** | admin 角色名称/描述/权限/保存/删除全部放开 |
| Users.vue | **0** | 用户名、重置密码均可编辑 |
| Messages.vue | **0** | 已读/未读双向可切换 |
| Trash.vue | **0** | 清空按钮不再禁用 |
| Logs.vue | **0** | — |
| ApiDocs.vue | **0** | — |
| Assets.vue | **0** | 导出字段不再锁定 asset_code；导出按钮常可用，未选字段时点击提示 |
| Import.vue | **0** | 确认导入按钮常可用，无有效数据时点击提示 |
| Inventory.vue | **0** | 盘点数量输入常可用（权限前置提示 + 后端兜底）；导出报告常可用（未完成时提示状态）；执行扫码常可用（空输入提示） |

> 全站扫描模式 `:disabled|disabled=|:readonly|readonly=` 结果：**0 处**。

## 二、逐项：只读项 → 可编辑控件 / 权限 / 生效方式

### 第 7 轮新增：管理员判定统一改造（消除硬编码）

此前后端 `security.superRole` 虽可配置，但存在 4 类硬编码旁路，导致"改了超级角色键后系统行为不一致"。本轮全部打通：

| 硬编码位置 | 原实现 | 改造后 |
|---|---|---|
| 后端 `auth.js requireRole` 中间件 | 30+ 处 `requireRole('admin')` 仅匹配字面量 admin | `requireRole` 始终放行 `superRole()`——改键后管理员专属接口立即跟随 |
| 后端 `auth.js requirePermission` | `role === 'admin'` 硬编码放行 | 改为 `role === superRole()` |
| 后端 `/auth/login`、`/auth/refresh`、`/auth/me` | 响应不含超级角色标志 | 均新增 `isSuper: role === superRole()` 字段 |
| 前端 `stores/auth.ts isAdmin` | `role === 'admin'` 硬编码 | `isSuper === true \|\| role === 'admin'`（旧会话兼容回退），`fetchUser` 存储 `isSuper` |
| 前端 `types/index.ts User/UserForm` | `role: 'admin' \| 'user'` 字面量联合 | `role: string` + `isSuper?: boolean`（角色键完全可自定义） |

**生效链路**：运行配置页修改 `security.superRole`（非重启项，保存即时生效）→ 后端 `requireRole`/`requirePermission`/`resolvePermissions`/`hasPermission` 实时读取新键 → 用户重新登录或刷新页面时 `/auth/me` 返回新 `isSuper` → 前端 `isAdmin` getter 跟随 → 管理员菜单（权限管理/系统设置/回收站/API 文档）、监控页编辑框、系统设置 Tab、各类删除按钮的可见性全部同步。**部署后管理员身份可整体迁移到任意角色键，无需改源码。**

**依赖此机制的界面项**（`v-if="isAdmin"` 形态，非 disabled）：主导航 4 个管理员菜单（MainLayout）、监控页 13 个就地编辑框与保存按钮（非管理员有 `v-else` 只读文本兜底）、系统设置 5 个管理员 Tab 与面板操作区、消息标记未读/删除、盘点/维修/报废/调拨 4 页删除按钮——它们的可见性现在完全由可配置超级角色决定。

### 既有逐项清单

| 项 | 可编辑控件/入口 | 权限 | 生效方式 | 校验 | 错误处理 |
|---|---|---|---|---|---|
| 个人资料：用户名/姓名/角色/创建时间 | el-input / el-select | 管理员 | `PUT /settings/profile/admin` 即时 | 用户名 3-30 位合法字符且唯一；时间 `YYYY-MM-DD HH:mm:ss` | 400 回显 |
| 系统信息：名称/版本/数据库/服务器时间 | 就地 el-input + 保存 | 管理员 | `PUT /display-overrides` 即时 | 文本 ≤200 字 | 400 逐项提示 |
| 资产统计 / 数据统计全部计数 | 就地 el-input + 保存 | 管理员 | 同上即时 | 同上 | 同上 |
| 数据库连接当前信息：类型/状态/地址/表数/时间 | 就地 el-input + 保存连接信息 | 管理员 | 同上即时 | 同上 | 同上 |
| 监控三卡片：CPU/内存/运行/主机名/库类型/大小/路径/Node/环境/端口/限流/加密 | 就地 el-input + 卡片保存 | 管理员 | 同上即时 | 同上 | 同上 |
| 运行配置 20+ 项（端口/CORS/JWT/bcrypt/备份/登录锁定等） | 「运行配置」Tab 分组表单 | 管理员 | 存 `system_configs`，启动期项重启生效、其余即时 | 定义内置 min/max/格式校验 | 400 列出错误项 |
| 数据库类型切换 MySQL/MSSQL/Access | 单选 + 连接表单 +「应用并切换」 | 管理员 | 验证→备份→切换→补表→失败回滚 | 按类型必填项校验 | 失败自动回滚 |
| 备份 / 修复 / 初始化 / Access 导入 | 对应操作按钮 | 管理员 | 即时执行，结果弹窗反馈 | 参数校验 | 错误回显 |
| 内置角色：名称/描述/权限/保存/删除（含 admin） | 可编辑表单 + 按钮 | 管理员 | `PUT/DELETE /permissions/roles/:key` 即时 | 名称非空、权限数组 | 400 回显 |
| 用户：新增/编辑/删除/重置密码 | 弹窗表单，密码管理员自定义 | 管理员 | `PUT /master/users/:id` 即时 | 用户名合法唯一；密码 ≥8 位含字母数字 | 前后端双重校验 |
| 消息：已读/未读、全部已读、删除 | 按钮双向切换 | 已读所有用户；未读/删除管理员 | `PUT /messages/:id/[read|unread]` 即时 | — | 错误回显 |
| 回收站：恢复/彻底删除/清空 | 按钮 | 管理员 | 即时执行 | 二次确认 | 错误回显 |
| 资产导出：字段勾选（含 asset_code） | 复选框全部可选 | 登录用户 | 即时 | — | — |
| 资产导出：确认导出按钮 | 按钮 | 登录用户 | 未选字段时提示"请至少选择一个导出字段" | 前置校验提示 | 提示后不执行 |
| 数据导入：确认导入按钮 | 按钮 | 登录用户 | 无有效数据时提示"没有有效数据可导入…" | 前置校验提示 | 提示后不执行 |
| 盘点：实际数量输入 | el-input-number 常可用 | 保存时校验 `inventory:execute` 权限 | 无权限提示"可在权限管理页申请开启"；后端 `requirePermission` 兜底 403 | 数量 ≥0 | 保存失败显示后端错误信息（不再静默） |
| 盘点：导出报告按钮 | 按钮常可用 | 登录用户 | 任务未完成时提示当前状态 | 状态前置提示 | 提示后不执行 |
| 盘点：执行扫码按钮 | 按钮常可用 | 保存时校验权限 | 空输入提示"请先输入资产编码，或从文件导入" | 前置校验提示 | 提示后不执行 |

## 三、改动范围

**新增**：`backend/src/configCenter.js`、`backend/src/displayOverride.js`、`backend/src/routes/runtimeConfig.js`、`frontend/public/config.js`
**修改（后端）**：`index.js`、`rbac.js`、`password.js`、`backup.js`、`init.js`、`routes/{auth,settings,monitoring,permissions,master,messages}.js`
**修改（前端）**：`views/{SystemSettings,Monitoring,Permissions,Users,Messages,Trash,Assets,Import,Inventory}.vue`、`stores/auth.ts`、`types/index.ts`、`api/index.ts`、`env.d.ts`、`index.html`、`vite.config.js`、`router/__tests__/guards.spec.js`、`stores/__tests__/auth.spec.js`
**修改（后端 · 第 7 轮）**：`routes/auth.js`（requireRole 放行 superRole、requirePermission 对接 superRole、login/refresh/me 返回 isSuper）、`routes/auth.ts`（同步源文件）
**移除**：`components/DisplayOverrideDialog.vue`（改为就地编辑后删除）

> 本轮（第 6 轮）实际改动：`Assets.vue`（去掉 asset_code 锁定与导出按钮禁用 + doExport 前置校验）、`Import.vue`（去掉导入按钮禁用 + confirmImport 提示）、`Inventory.vue`（去掉 3 处禁用 + saveItem 权限提示与错误回显 + exportDiffReport 状态提示 + executeBatchScan 空输入提示）。

## 四、部署后验证点

- **编辑**：上表每一项均可直接进入编辑态，无灰显字段。
- **保存**：就地编辑/运行配置保存后刷新页面，值仍为新值；重启后仍保留（`system_configs`）。
- **取消**：就地编辑「取消」、运行配置「取消/重新加载」恢复服务端值。
- **权限**：非管理员登录，控制面板页面不可访问（路由守卫）；直接调 API 返回 403。
- **超级角色迁移（第 7 轮新增）**：运行配置将 `security.superRole` 改为其它角色键并保存 → 新键用户重新登录后可见管理员菜单与编辑框、可访问管理员接口；原 admin（不再是超级角色）行为回归普通角色权限。
- **持久化**：查 `system_configs` 的 `runtime.*` 与 `display.overrides` 记录；`dist/config.js` 改 API_BASE 强刷生效。
- **执行结果**：数据库切换/备份/修复/初始化/导入均返回结果提示；失败场景自动回滚到原库。
- **异常**：端口越界、用户名重复、密码强度不足、时间格式错误、文本超长、非法角色键均给出明确错误且不落库。

## 五、验证记录

- **全站**（含业务页面与组件）`:disabled|disabled=|:readonly|readonly=` 扫描结果为 **0 处**。
- 控制面板 8 个页面 + 业务 3 个页面 disabled/readonly 数量全部为 **0**。
- 前后端硬编码角色判断扫描：`requireRole`/`requirePermission`/`isAdmin`/`isSuper` 全部来自可配置 `security.superRole`（仅前端保留 `role === 'admin'` 作为旧会话兼容回退）。
- 后端全部 `.js` 文件 `node --check` 通过；后端测试 **23/23** 通过。
- 前端 `vite build` 成功；前端单元测试 **30/30** 通过（含 isSuper 优先级与透传新用例）。
- API 实测：就地编辑保存即时回显、运行配置保存/校验/重置/403、超级角色可配置、admin 角色可删除且不锁死。
