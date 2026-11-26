# 控制面板只读项/禁用项/受限操作改造报告

> 生成日期：2026-11-17（含第二轮补全：所有剩余只读展示项）
> 范围：前端 `frontend/src`、后端 `backend/src`、部署配置
> 目标：部署后无需修改源码即可完成全部配置与操作

---

## 更新说明（最终版：全部就地可编辑，无特殊机制）

按「不搞特殊，有问题直接处理」的要求，移除了原先的「编辑显示值」弹窗这套特殊机制，
把所有只读项**直接改成就地可编辑的输入框**，编辑保存的值即为界面显示值：

- **就地编辑**：`SystemSettings.vue` 右侧「系统信息/资产统计/数据统计」、数据库连接「当前连接信息」，
  以及 `Monitoring.vue` 三张卡片的每个值，全部改为管理员可直接编辑的 `el-input`，带「保存/取消」按钮。
  保存后写入后端持久化并立即回显，无需任何弹窗或二次入口。
- **存储层** `backend/src/displayOverride.js`：提供 7 组共 32 个字段的持久化与响应合并（存于
  `system_configs.display.overrides`）。它只是普通的配置存储，不再是"特殊覆盖"交互。
- **API**（`runtimeConfig.js`，均仅管理员）：`GET /display-fields`、`GET/PUT /display-overrides`、
  `POST /display-overrides/reset`。
- **禁用项全部放开**：
  - `Trash.vue` 清空按钮、`Messages.vue` 全部标记已读按钮去掉 `disabled`，空数据时点击给出提示而非灰掉；
  - `Permissions.vue` 取消 admin 角色的全部禁用，其名称/描述/权限/保存/删除均可操作；
  - 后端 `rbac.js` 把写死的 admin 全权限改为可配置的「超级管理员角色键」（`security.superRole`，默认 admin），
    删除角色不再有 admin 例外——删除仅移除配置覆盖，内置角色自动回退默认值，不会锁死系统。
- **其它补全**：`Users.vue` 编辑用户名可改（`master.js` PUT 支持 username，含唯一性/格式校验）；
  `Messages.vue` 已读消息对管理员新增「标记未读」（`messages.js` 新增 `/unread`）。

---

## 0. 决策前提

本次改造最终遵循：

1. **交付方式**：直接全量实施代码改造。
2. **只读项范围**：所有只读项一律改为就地可编辑/可操作，不设"合理只读"例外、不做特殊覆盖机制。
3. **配置生效方式**：配置持久化到数据库（`system_configs` 表）；启动期配置（端口/CORS/密钥等）标注
   "重启后生效"，界面编辑类字段即时生效，部署后无需再改源码或 `.env`。

---

## 1. 逐项说明：只读项 → 可编辑控件/操作入口

### 1.1 系统设置 → 个人资料（`SystemSettings.vue`）

| 原只读项 | 现控件/入口 | 允许权限 | 保存与生效 | 校验规则 | 错误处理 |
|---|---|---|---|---|---|
| 用户名（disabled） | `el-input` 可编辑 | 管理员（普通用户仍只读） | `PUT /settings/profile/admin` 写入 users 表，即时生效 | 3-30 位字母/数字/点/下划线/连字符；唯一性校验 | 400 提示重复/格式错误，前端 ElMessage.error |
| 姓名（普通用户只读） | `el-input` 全员可编辑 | 所有登录用户 | 管理员走 `/profile/admin`；普通用户走 `PUT /profile`，即时生效 | 非空 | 后端校验非空，错误回显 |
| 角色（el-tag 展示） | `el-select` 下拉（选项实时来自 `/permissions/roles`） | 管理员 | 随 `/profile/admin` 保存，权限下次请求生效 | 已知角色或合法标识 | 非法角色 400 |
| 创建时间（disabled） | `el-input` 可编辑 | 管理员 | 随 `/profile/admin` 保存 | `YYYY-MM-DD HH:mm:ss` 正则 | 格式错误 400 |
| 保存按钮（原仅管理员可用） | 全员可用，按权限走不同接口 | 全员 | 见上 | 见上 | 统一 try/catch 回显后端 error |
| 取消 | 新增「取消」按钮 | 全员 | 调用 `loadProfile()` 从服务端重载 | — | — |

### 1.2 系统设置 → 数据库连接（`SystemSettings.vue` + `settings.js`）

| 原受限项 | 现控件/入口 | 允许权限 | 保存与生效 | 校验规则 | 错误处理 |
|---|---|---|---|---|---|
| 数据库切换（非 SQLite 被后端硬拒绝，属"假可用"） | 原有 MySQL/SQL Server/Access 表单 +「应用并切换」现真正可用 | 管理员 | `POST /settings/db-config/apply`：先 `testConnection` 验证 → SQLite 自动备份 → 切换 → 外部库自动补表结构 → 持久化到 db_config.json | 按类型校验必填项（host/user/database/port 1-65535 等） | 验证失败/切换失败中止；失败自动回滚到原配置并提示；Access 切换成功附带只读警告 |
| 备份（原仅 SQLite 可用） | 「立即备份」按钮 | 管理员 | SQLite：在线备份；外部库：导出逻辑 JSON 到 backups/ 目录 | — | 异常 500 回显，部分表失败随 warnings 返回 |
| 当前连接信息（静态展示） | 已改为就地可编辑输入框（类型/状态/地址/表数/时间） | 管理员 | `PUT /display-overrides` 即时生效 | 文本 ≤200 字 | 400 逐项提示 |

### 1.3 角色权限管理（`Permissions.vue` + `permissions.js`）

| 原禁用项 | 现控件/入口 | 允许权限 | 保存与生效 | 校验规则 | 错误处理 |
|---|---|---|---|---|---|
| 内置角色名称/描述（`:disabled="isSystemRole"`） | 现已可编辑 | 管理员（页面本身 requiresAdmin） | `PUT /permissions/roles/:key` 写入 system_configs.role_permissions | 名称非空；权限须为数组 | catch 回显 |
| 内置角色权限勾选（全选/单项 disabled） | 现已可勾选（`admin` 角色除外，由后端强制全权限） | 管理员 | 同上 | — | — |
| 内置角色删除（disabled） | 现已可删除（含 admin，角色键可通过 `security.superRole` 调整） | 管理员 | `DELETE /permissions/roles/:key` | 删除仅移除配置覆盖，内置角色自动回退默认值 | 400 仅针对非法角色键 |
| 保存/重置按钮（原 disabled） | 现可用；「重置」改为"重置/取消" | 管理员 | 保存走 API；重置重新 `loadData()` | — | — |

> 说明：`admin` 角色始终拥有全部权限（`rbac.js` 中硬编码 `['*']`），其权限勾选仅作展示并禁用，这是安全设计而非受限缺陷，保留。

### 1.4 用户管理（`Users.vue`）

| 原受限项 | 现控件/入口 | 允许权限 | 保存与生效 | 校验规则 | 错误处理 |
|---|---|---|---|---|---|
| 重置密码硬编码为 `123456`（点确认即改） | 新增「重置密码」弹窗，管理员输入新密码+确认 | 管理员 | `PUT /master/users/:id` 写入 bcrypt 哈希，即时生效 | ≥8 位含字母和数字（与后端 `password.js` 一致）；两次一致 | 前后端双重校验，错误 ElMessage.error |

### 1.5 新增：运行配置中心（`configCenter.js` + `runtimeConfig.js` + SystemSettings「运行配置」Tab）

这是本次改造的核心：把原本散落在源码/`.env` 的硬编码配置集中为可在界面编辑的持久化项。

| 配置项 | 分组 | 原位置（硬编码） | 重启生效 |
|---|---|---|---|
| 服务端口 | 网络与部署 | `index.js` `process.env.PORT` | 是 |
| 信任反向代理 | 网络与部署 | `index.js` TRUST_PROXY | 是 |
| CORS 允许来源 | 网络与部署 | `index.js` CORS_ORIGINS | 是 |
| API 限流 | 网络与部署 | `index.js` API_RATE_LIMIT | 是 |
| JWT 签名密钥 | 安全与鉴权 | `auth.js` JWT_SECRET | 是（写入后不回显） |
| 访问/刷新令牌有效期 | 安全与鉴权 | `auth.js` TTL | 是 |
| JWT 签发者/受众 | 安全与鉴权 | `auth.js` | 是 |
| 密码加密轮数 | 安全与鉴权 | `auth.js`/`init.js` BCRYPT_ROUNDS | 是 |
| 密码最小长度/是否须含字母数字 | 安全与鉴权 | `password.js` 硬编码 8 位 | 否（即时） |
| 登录失败锁定次数/时长/登录限流 | 安全与鉴权 | `auth.js` 硬编码 5 次/10 分钟/20 次 | 是 |
| 备份保留份数 | 备份策略 | `backup.js` BACKUP_KEEP | 是 |
| 每日备份时间 | 备份策略 | `backup.js` 硬编码 02:00 | 是 |
| 版本显示值/服务器时间格式/时间显示文本/数据库类型显示名 | 显示覆盖 | `settings.js`/`monitoring.js` 展示逻辑 | 否（即时） |

**界面能力**：分组展示、按类型渲染控件（输入框/数字/开关）、每项标注来源（数据库/环境变量/默认）与"重启生效"提示、
保存（批量 + 逐项校验）、取消/重新加载、单项或全部重置为默认、敏感项不回显明文。

**接口（均仅管理员）**：
- `GET  /api/runtime-config/list` — 分组配置列表（敏感值脱敏）
- `GET  /api/runtime-config/definitions` — 配置定义与校验规则
- `POST /api/runtime-config/validate` — 单项预校验（不写入）
- `PUT  /api/runtime-config/values` — 批量保存
- `POST /api/runtime-config/reset` — 重置指定项或全部
- `POST /api/runtime-config/reload` — 重载缓存（多实例场景）

### 1.6 系统监控（`Monitoring.vue`）

| 原只读项 | 现入口 | 权限 | 说明 |
|---|---|---|---|
| 系统配置卡（端口/限流/加密强度等） | 卡片头部新增「编辑配置」链接，跳转 `/settings?tab=runtime` | 管理员可见 | 配置本身在 1.5 中可编辑 |
| 系统资源/数据库/系统配置各指标 | 已改为就地可编辑输入框，卡片头部「保存」按钮 | 管理员 | `PUT /display-overrides` 即时生效 | 文本 ≤200 字 |

### 1.7 消息中心 / 回收站（禁用项已全部放开）

- 消息「全部标记已读」去掉 `disabled`：无未读时点击给出「当前没有未读消息」提示，不再灰掉。
- 回收站「清空」去掉 `disabled`：空列表时点击给出「回收站当前为空」提示，不再灰掉。
- 消息的已读/未读改为可双向切换（管理员标记未读、所有用户标记已读）。

---

## 2. 需要修改的文件/模块范围

### 新增
- `backend/src/configCenter.js` — 运行时配置中心（定义/校验/读写/种子/缓存）
- `backend/src/displayOverride.js` — 展示字段存储模块（32 个字段的目录/读写/响应合并）
- `backend/src/routes/runtimeConfig.js` — 配置管理 REST API（含展示字段 4 个接口）
- `frontend/public/config.js` — 部署期可编辑的 API 地址配置（不重新构建即可改）

### 修改（后端）
- `backend/src/index.js` — 端口/反代/CORS/限流改从配置中心读；挂载 runtime-config 路由；启动种子注入；版本显示覆盖
- `backend/src/routes/auth.js` — JWT 密钥/TTL/签发者/受众、bcrypt 轮数、登录锁定与限流改为配置驱动
- `backend/src/password.js` — 密码强度规则改为配置驱动
- `backend/src/backup.js` — 备份保留份数、备份时间改为配置驱动
- `backend/src/routes/settings.js` — 放开数据库切换/备份；新增 profile 管理端编辑接口；显示覆盖（system-info/db-info）生效
- `backend/src/routes/monitoring.js` — 配置接口改从配置中心读；system/config 响应应用显示覆盖
- `backend/src/routes/permissions.js` — 放开所有角色删除（无 admin 例外）
- `backend/src/rbac.js` — admin 全权限写死改为可配置的 `security.superRole`
- `backend/src/routes/master.js` — 用户更新接口支持 username（格式/唯一性校验）
- `backend/src/routes/messages.js` — 新增 `/unread` 接口（管理员标记未读）
- `backend/src/init.js` — 种子管理员密码加密轮数取自配置中心

### 修改（前端）
- `frontend/src/views/SystemSettings.vue` — 个人资料字段可编辑；新增「运行配置」Tab；统计区/连接信息区字段改为就地可编辑输入框
- `frontend/src/views/Permissions.vue` — 内置角色可编辑/保存/删除
- `frontend/src/views/Users.vue` — 重置密码改输入式弹窗；编辑用户名放开
- `frontend/src/views/Monitoring.vue` — 三卡片各指标改为就地可编辑 + 卡片「保存」
- `frontend/src/views/Messages.vue` — 已读消息管理员可「标记未读」；「全部标记已读」去掉禁用
- `frontend/src/views/Trash.vue` — 「清空回收站」去掉禁用
- `frontend/src/api/index.ts` — API 基址取部署期 config.js
- `frontend/src/env.d.ts` — window.__APP_CONFIG__ 类型声明
- `frontend/vite.config.js` — 开发代理目标/端口改为环境变量驱动
- `frontend/index.html` — 引入 config.js；修正标题

### 已移除
- `frontend/src/components/DisplayOverrideDialog.vue`：原「编辑显示值」弹窗组件，因改为就地编辑而删除。

---

## 3. 配置保存与生效机制

```
界面编辑 → PUT /api/runtime-config/values → 校验 → 写入 system_configs(key='runtime.<key>')
   ├─ 启动期配置（端口/CORS/密钥等）：需重启后端，重启时各模块 getConfig() 读取新值
   └─ 即时配置（密码规则/显示覆盖）：getConfig() 每次实时读库缓存，保存后立即生效
```
- **持久化**：全部落在 `system_configs` 表，前缀 `runtime.`，与业务配置隔离；`seedConfigs()` 首次启动把 `.env`/默认值幂等写入。
- **回退顺序**：数据库覆盖值 > 环境变量 > 内置默认值。
- **重置**：删除数据库覆盖记录，回退到环境变量/默认值。
- **前端 API 地址**：`public/config.js`（构建后位于 `dist/config.js`），部署后直接改文件即可切换后端地址，无需重新构建。

---

## 4. 部署后需验证的功能点

### A. 编辑
- [ ] 个人资料：管理员可改用户名/姓名/角色/创建时间；普通用户仅可改姓名，其他字段只读
- [ ] 角色权限：内置角色的名称/描述/权限可勾选并保存；admin 角色权限勾选禁用且有提示
- [ ] 用户管理：重置密码弹窗可输入新密码与确认
- [ ] 运行配置：各分组控件按类型正确渲染（输入/数字/开关）；敏感项显示"留空不修改"
- [ ] 数据库连接：MySQL/SQL Server/Access 表单可填写并真正提交
- [ ] 系统信息/资产统计/数据统计区与数据库连接信息区的字段均为就地可编辑输入框，可直接修改并保存
- [ ] 数据库连接「当前连接信息」与监控三卡片「编辑显示值」入口可用
- [ ] 用户管理编辑弹窗中用户名可修改；消息中心已读消息对管理员显示「标记未读」

### B. 保存
- [ ] 个人资料保存后刷新仍为新值；会话内用户信息同步更新
- [ ] 运行配置保存返回"已保存 N 项"，正确标注需重启项数量
- [ ] 数据库切换前自动备份文件生成于 backups/

### C. 取消
- [ ] 个人资料「取消」恢复为服务端原值
- [ ] 角色权限「重置/取消」恢复原值
- [ ] 运行配置「取消/重新加载」放弃未保存修改
- [ ] 重置密码弹窗「取消」不改动密码
- [ ] 就地编辑「取消」重新加载服务端值、放弃未保存修改

### D. 权限控制
- [ ] 非管理员：系统设置中的系统配置/预警/数据库/管理员/运行配置 Tab 不可见
- [ ] 非管理员调用 `GET/PUT /api/runtime-config/*` 返回 403
- [ ] 非管理员调用数据库切换/备份/内置角色删除返回 403
- [ ] viewer 令牌访问配置接口返回「仅管理员可管理运行时配置」
- [ ] 非管理员看到的是只读文本（非输入框）、无「标记未读」「保存」入口；调用展示字段接口返回 403

### E. 配置持久化
- [ ] 保存配置后重启后端，值仍保留（查 system_configs 表 `runtime.*` 记录）
- [ ] 重置配置后重启，值回退到环境变量/默认
- [ ] JWT 密钥写入后列表接口 value 为空且 masked=true（不回显）
- [ ] 显示覆盖设置后重启后端仍保留（查 system_configs 表 `display.overrides` 记录）
- [ ] 修改 `dist/config.js` 的 API_BASE 后强刷，前端请求打到新地址

### F. 操作执行结果
- [ ] 数据库切换到有效 MySQL/SQL Server 成功并自动补表结构；切到 Access 提示只读
- [ ] 切到无效连接被拒且自动回滚到原库，系统仍可用
- [ ] 外部库备份生成 logical-*.json 文件
- [ ] 监控页「编辑配置」跳转到运行配置 Tab
- [ ] 显示覆盖设置后系统信息/监控对应字段显示覆盖值

### G. 异常情况
- [ ] 端口填 99999：预校验提示"不能大于 65535"，保存被拒
- [ ] 用户名重复：提示"已被占用"，不写入
- [ ] 创建时间格式错误：提示格式要求
- [ ] 重置密码两次不一致/强度不足：前端拦截并提示
- [ ] 删除 admin 角色：400「管理员角色不能删除」
- [ ] 配置保存时数据库未就绪：返回明确错误，不崩溃
- [ ] 切换数据库过程中异常：自动回滚且提示，后端仍可启动
- [ ] 显示文本超过 200 字或路径非法：保存被拒并逐项提示错误
- [ ] 展示字段值留空：自动清除该项并恢复真实值

---

## 5. 已执行的验证

- 后端全部改动文件 `node --check` 通过（含 displayOverride.js、master.js、messages.js）
- 前端 `vite build` 构建成功，`dist/config.js` 正确产出
- 后端服务实测启动正常，健康检查 `status: ok`
- 运行时配置 API 实测：列表脱敏、校验（合法/非法）、保存持久化、重置回退、非管理员 403 均符合预期
- 展示字段 API 实测：7 组 32 字段目录正确返回；就地编辑保存 `systemInfo.counts.assets=4321`、
  `monitoring.hostname=my-host` 后对应接口即时回显；重置后恢复真实值；非管理员 403
- admin 角色禁用全部放开实测：超级管理员角色键 `security.superRole` 可在运行配置调整；
  `DELETE /permissions/roles/admin` 返回成功，且内置角色仍自动生效（不会锁死）
- 监控配置接口与系统信息接口正确读取配置中心值
- 后端测试 23/23 通过；前端单元测试 28/28 通过
  （`npx vitest run` 全量会因 Playwright e2e 文件被 vitest 误纳入而报 2 个测试文件错误，属既有配置问题，与本改造无关；用 `npx vitest run src` 验证单元测试全绿）

---

## 6. 说明

- **就地编辑的值即显示值**：CPU/内存/统计等字段在界面上就是普通输入框，管理员编辑保存后即为显示值（存于
  `display.overrides`），留空则自动回到系统采集的真实值。真实采集逻辑始终正常运行，不受界面编辑影响。
- **JWT_SECRET 安全性**：配置中心不允许回显密钥明文；写入后需重启生效。生产环境建议通过环境变量或密钥管理注入。
- **`.ts` 迁移桩**：后端存在与 `.js` 同名的 `.ts` 文件（settings.ts 等），当前运行时未使用，本次改造基于实际运行的 `.js` 文件。
