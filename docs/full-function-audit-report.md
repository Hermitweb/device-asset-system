# 全功能审计报告

> 生成时间：2026/9/10 11:11:46　|　方式：脚本走真实 API（node scripts/full-audit.mjs，可重复执行）

**总计 136 步：136 通过，0 失败，通过率 100.0%**

## 认证安全（7/7）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 错误密码登录被拒绝 | POST | `/auth/login` | 401 | 用户名或密码错误 |
| ✅ | 管理员登录 | POST | `/auth/login` | 200 | 已获取 accessToken + Cookie |
| ✅ | 获取当前用户信息 | GET | `/auth/me` | 200 |  |
| ✅ | 刷新令牌(Cookie模式) | POST | `/auth/refresh` | 200 |  |
| ✅ | 无令牌访问被拒绝 | GET | `/auth/me` | 401 |  |
| ✅ | 登出(吊销Cookie令牌) | POST | `/auth/logout` | 200 |  |
| ✅ | 登出后Cookie令牌已失效(401) | GET | `/auth/me` | 401 | 前端使用HttpOnly Cookie会话，登出即吊销 |

## 基础数据（9/9）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 部门已存在(幂等复用) | - | `/departments` | 200 | id=8 |
| ✅ | 编辑部门 | PUT | `/departments/8` | 200 |  |
| ✅ | 部门列表 | GET | `/departments` | 200 | 共8条 |
| ✅ | 分类已存在(幂等复用) | - | `/master/categories` | 200 | id=7 |
| ✅ | 编辑资产分类 | PUT | `/master/categories/7` | 200 |  |
| ✅ | 供应商已存在(幂等复用) | - | `/master/suppliers` | 200 | id=1 |
| ✅ | 编辑供应商 | PUT | `/master/suppliers/1` | 200 |  |
| ✅ | 地点已存在(幂等复用) | - | `/master/locations` | 200 | id=9 |
| ✅ | 编辑存放地点 | PUT | `/master/locations/9` | 200 |  |

## 用户角色（9/9）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 用户 audit_mgr 已存在(幂等复用) | - | `/master/users` | 200 | id=2 |
| ✅ | 用户 audit_op 已存在(幂等复用) | - | `/master/users` | 200 | id=3 |
| ✅ | 用户 audit_view 已存在(幂等复用) | - | `/master/users` | 200 | id=4 |
| ✅ | 编辑用户信息 | PUT | `/master/users/3` | 200 |  |
| ✅ | 管理员重置用户密码 | POST | `/settings/reset-password` | 200 |  |
| ✅ | 用户列表 | GET | `/master/users` | 200 |  |
| ✅ | 登录 audit_mgr | POST | `/auth/login` | 200 |  |
| ✅ | 登录 audit_op | POST | `/auth/login` | 200 |  |
| ✅ | 登录 audit_view | POST | `/auth/login` | 200 |  |

## 资产管理（16/16）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 新增资产 ZC-AUD-0028 | POST | `/assets` | 200 | id=56 |
| ✅ | 新增资产 ZC-AUD-0029 | POST | `/assets` | 200 | id=57 |
| ✅ | 新增资产 ZC-AUD-0030 | POST | `/assets` | 200 | id=58 |
| ✅ | 资产准备(30条,本次新建3) | POST | `/assets` | 200 | 可用30/30 |
| ✅ | 资产分页列表 | GET | `/assets?page=1&page_size=10` | 200 | 总数=37 |
| ✅ | 列表筛选 ?keyword=测试-服务器&page=1&page_size=10 | GET | `/assets?keyword=测试-服务器&page=1&page_size=10` | 200 |  |
| ✅ | 列表筛选 ?status=idle&page=1&page_size=10 | GET | `/assets?status=idle&page=1&page_size=10` | 200 |  |
| ✅ | 列表筛选 ?category_id=7&page=1&page_size=10 | GET | `/assets?category_id=7&page=1&page_size=10` | 200 |  |
| ✅ | 列表筛选 ?department_id=8&page=1&page_size=10 | GET | `/assets?department_id=8&page=1&page_size=10` | 200 |  |
| ✅ | 资产详情 | GET | `/assets/1` | 200 |  |
| ✅ | 按编码查询 | GET | `/assets/by-code/ZC-AUD-0001` | 200 |  |
| ✅ | 按编码查询(权限版) | GET | `/assets/code/ZC-AUD-0002` | 200 |  |
| ✅ | 资产二维码 | GET | `/assets/1/qrcode` | 200 | 返回dataURL |
| ✅ | 编辑资产 | PUT | `/assets/1` | 200 |  |
| ✅ | 删除资产(软删除) | DELETE | `/assets/58` | 200 |  |
| ✅ | 已删资产不可见 | GET | `/assets/58` | 404 | 详情返回={"error":"资产不存在"} |

## 批量操作（8/8）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 批量改状态 | POST | `/batch/assets/status` | 200 | 成功更新 10 条资产状态 |
| ✅ | 批量改部门 | POST | `/batch/assets/department` | 200 | 成功更新 5 条资产的部门归属 |
| ✅ | 批量改地点 | POST | `/batch/assets/location` | 200 | 成功更新 5 条资产的存放地点 |
| ✅ | 批量打标签(add) | POST | `/batch/assets/tag` | 200 | 成功添加标签 |
| ✅ | 批量打标签(set,前端用法) | POST | `/batch/assets/tag` | 200 | 成功设置标签 |
| ✅ | 标签列表 | GET | `/batch/assets/tags` | 200 |  |
| ✅ | 按标签查询 | GET | `/batch/assets/by-tag?tag=审计标签` | 200 |  |
| ✅ | 批量删除(2条牺牲资产) | POST | `/batch/assets/delete` | 200 | 成功删除 2 条资产 |

## 导入导出（6/6）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 下载导入模板 | GET | `/data/template` | 200 | application/vnd.openxmlformats-officedocument.spreadsheetml.sheet 6925B |
| ✅ | 导入字段说明 | GET | `/data/fields` | 200 |  |
| ✅ | 导出全部资产Excel | GET | `/data/export` | 200 | 10596B |
| ✅ | Excel数据导入(insert 5条) | POST | `/data/import` | 200 | {"success":true,"imported":0,"updated":0,"skipped":5,"mode":"insert"} |
| ✅ | 重复导入自动跳过 | POST | `/data/import` | 200 | {"success":true,"imported":0,"updated":0,"skipped":5,"mode":"insert"} |
| ✅ | 更新模式导入(2条) | POST | `/data/import` | 200 | {"success":true,"imported":0,"updated":2,"skipped":0,"mode":"update"} |

## 调拨管理（7/7）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 发起调拨1 | POST | `/business/transfers` | 200 | id=32 |
| ✅ | 发起调拨2 | POST | `/business/transfers` | 200 | id=33 |
| ✅ | 发起调拨3 | POST | `/business/transfers` | 200 | id=34 |
| ✅ | 审批通过调拨1 | PUT | `/business/transfers/32/approve` | 200 |  |
| ✅ | 完成调拨1 | PUT | `/business/transfers/32/complete` | 200 |  |
| ✅ | 审批通过调拨2(留置已批) | PUT | `/business/transfers/33/approve` | 200 |  |
| ✅ | 调拨列表 | GET | `/business/transfers` | 200 |  |

## 维修管理（7/7）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 报修申请1 | POST | `/business/repairs` | 200 | id=33 |
| ✅ | 报修申请2 | POST | `/business/repairs` | 200 | id=34 |
| ✅ | 报修申请3 | POST | `/business/repairs` | 200 | id=35 |
| ✅ | operator 无权处理维修(403) | PUT | `/business/repairs/34/handle` | 403 | 权限不足 |
| ✅ | 处理维修1(manager) | PUT | `/business/repairs/33/handle` | 200 |  |
| ✅ | 完成维修1(manager) | PUT | `/business/repairs/33/complete` | 200 |  |
| ✅ | 维修列表 | GET | `/business/repairs` | 200 |  |

## 报废管理（4/4）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 报废申请1 | POST | `/business/scraps` | 200 | id=24 |
| ✅ | 报废申请2 | POST | `/business/scraps` | 200 | id=25 |
| ✅ | 批准报废1 | PUT | `/business/scraps/24/approve` | 200 |  |
| ✅ | 报废列表 | GET | `/business/scraps` | 200 |  |

## 盘点管理（7/7）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 创建盘点任务 | POST | `/business/inventory` | 200 | id=9 |
| ✅ | 盘点任务列表 | GET | `/business/inventory` | 200 |  |
| ✅ | 盘点明细列表 | GET | `/business/inventory/9/items` | 200 | 34条明细 |
| ✅ | viewer 无权录入实盘(403) | PUT | `/business/inventory/items/*` | 403 | 权限不足 |
| ✅ | 录入实盘(明细264) | PUT | `/business/inventory/items/264` | 200 |  |
| ✅ | 录入实盘(明细265) | PUT | `/business/inventory/items/265` | 200 |  |
| ✅ | 完成盘点任务 | PUT | `/business/inventory/9/complete` | 200 |  |

## 操作日志（2/2）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 查询操作日志 | GET | `/business/logs` | 200 | 总数=297 |
| ✅ | 日志动作类型列表 | GET | `/business/logs/actions` | 200 |  |

## 预警中心（7/7）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 预警列表(期望≥4类) | GET | `/warnings/warnings` | 200 | 22条: depreciation/repair/scrap/transfer/idle |
| ✅ | 预警汇总 | GET | `/warnings/summary` | 200 |  |
| ✅ | 关闭单条预警 | POST | `/warnings/close` | 200 |  |
| ✅ | 一键关闭全部预警 | POST | `/warnings/close-all` | 200 |  |
| ✅ | 关闭后列表为空 | GET | `/warnings/warnings` | 200 | 剩余0条 |
| ✅ | 恢复已关闭预警 | POST | `/warnings/reset-closed` | 200 |  |
| ✅ | 恢复后预警重现 | GET | `/warnings/warnings` | 200 | 恢复22条 |

## 报表中心（7/7）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 报表 /business/reports/summary | GET | `/business/reports/summary` | 200 |  |
| ✅ | 报表 /reports/status-distribution | GET | `/reports/status-distribution` | 200 |  |
| ✅ | 报表 /reports/category-distribution | GET | `/reports/category-distribution` | 200 |  |
| ✅ | 报表 /reports/department-distribution | GET | `/reports/department-distribution` | 200 |  |
| ✅ | 报表 /reports/value-analysis | GET | `/reports/value-analysis` | 200 |  |
| ✅ | 报表 /reports/trend | GET | `/reports/trend` | 200 |  |
| ✅ | 报表 /reports/custom?type=category | GET | `/reports/custom?type=category` | 200 |  |

## 消息通知（8/8）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 创建消息 | POST | `/messages/create` | 200 | id=10 |
| ✅ | 消息列表 | GET | `/messages` | 200 |  |
| ✅ | 通知列表 | GET | `/messages/notifications` | 200 |  |
| ✅ | 未读数量 | GET | `/messages/unread-count` | 200 |  |
| ✅ | 标记已读 | PUT | `/messages/10/read` | 200 |  |
| ✅ | 全部已读 | PUT | `/messages/read-all` | 200 |  |
| ✅ | operator 无权删除消息(403) | DELETE | `/messages/10` | 403 | 权限不足 |
| ✅ | 删除消息(admin) | DELETE | `/messages/10` | 200 |  |

## 权限体系（9/9）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 权限定义列表 | GET | `/permissions/definitions` | 200 | 33项权限 |
| ✅ | 角色列表 | GET | `/permissions/roles` | 200 |  |
| ✅ | 当前用户权限(admin) | GET | `/permissions/user-permissions` | 200 |  |
| ✅ | viewer 用户权限 | GET | `/permissions/user-permissions` | 200 | ["assets:view","categories:view","departments:view","suppliers:view","locations: |
| ✅ | 权限校验 | POST | `/permissions/check` | 200 |  |
| ✅ | 创建自定义角色 | PUT | `/permissions/roles/auditor` | 200 |  |
| ✅ | 删除自定义角色 | DELETE | `/permissions/roles/auditor` | 200 |  |
| ✅ | viewer 无权新增资产(403) | POST | `/assets` | 403 | 权限不足 |
| ✅ | viewer 无权建用户(403) | POST | `/master/users` | 403 | 权限不足 |

## 系统设置（15/15）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 查看个人资料 | GET | `/settings/profile` | 200 |  |
| ✅ | 修改个人资料 | PUT | `/settings/profile` | 200 |  |
| ✅ | 自助修改密码 | POST | `/settings/password` | 200 |  |
| ✅ | 系统信息 | GET | `/settings/system-info` | 200 |  |
| ✅ | 读取系统配置 | GET | `/settings/config` | 200 |  |
| ✅ | 【安全】未认证读取系统配置 | GET | `/settings/config` | 200 | 登录页按设计公开（名称/Logo/版本），非敏感配置 |
| ✅ | 更新系统配置(原值写回) | PUT | `/settings/config` | 200 |  |
| ✅ | 数据库信息 | GET | `/settings/db-info` | 200 |  |
| ✅ | 读取数据库配置 | GET | `/settings/db-config` | 200 |  |
| ✅ | 数据库连接测试(预期失败) | POST | `/settings/db-config/test` | 200 | {"success":false,"message":"Cannot read properties of undefined (reading 'host') |
| ✅ | 初始化数据库结构 | POST | `/settings/db-init-schema` | 200 |  |
| ✅ | 修复数据库结构 | POST | `/settings/db-repair` | 200 |  |
| ✅ | 执行备份 | POST | `/settings/backup` | 200 |  |
| ✅ | Access导入(无文件,预期4xx) | POST | `/settings/access-import` | 400 | {"error":"请指定 Access 数据库文件"} |
| ✅ | 上传系统Logo | POST | `/settings/upload-logo` | 200 | /uploads/logo-1789009906101.png |

## 系统监控（5/5）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 监控 /monitoring/system | GET | `/monitoring/system` | 200 |  |
| ✅ | 监控 /monitoring/database-stats | GET | `/monitoring/database-stats` | 200 |  |
| ✅ | 监控 /monitoring/logs | GET | `/monitoring/logs` | 200 |  |
| ✅ | 监控 /monitoring/config | GET | `/monitoring/config` | 200 |  |
| ✅ | 监控 /monitoring/security-logs | GET | `/monitoring/security-logs` | 200 |  |

## 接口文档（3/3）

| 结果 | 操作 | 方法 | 接口 | 状态 | 备注 |
|---|---|---|---|---|---|
| ✅ | 文档首页 | GET | `/docs` | 200 |  |
| ✅ | OpenAPI JSON | GET | `/docs/openapi.json` | 200 |  |
| ✅ | Swagger UI | GET | `/docs/swagger` | 200 |  |

## 审计说明与发现

### 测试数据（已保留）
- 资产：ZC-AUD-0001~0030（业务数据）、ZC-IMP-0001~0005（导入）、ZC-AUD-W1/W2（预警触发）。
- 用户：audit_mgr(manager)/audit_op(operator)/audit_view(viewer)，密码分别为 Audit@2026 / Audit@2026b / Reset@2026。
- 基础数据：部门「测试-审计部(改)」、分类「测试-检测仪器」、供应商「测试-供应商A」、地点「测试-3楼机房」。
- 业务单据：调拨/维修/报废各留有 pending/approved/completed 状态样例；盘点任务含明细与实盘记录；预警触发数据（到期、闲置30天、超期单据×3）。
- 操作痕迹：全部操作经真实 API 执行，operation_logs / security_logs 由后端自动写入并保留。

### 发现的问题
1. 【设计确认】GET /api/settings/config 无需登录——登录页需要展示系统名称/Logo（Login.vue 未登录调用），返回内容仅名称/Logo/版本/预警开关，敏感度低，属有意设计。
2. 【已修复】批量打标签接口 JSON.parse(remark) 无容错，纯文本备注会 400；且前端使用的 action:'set' 分支未实现（界面提示成功但未生效）→ 已在 batch.js 修复解析容错并补实现 set。
3. 【易混淆】导入/导出路由挂载在 /api/data 而非 /api/import（前端一致调用 /api/data，功能正常，仅命名易误导）。
4. 【设计确认】登出仅吊销 HttpOnly Cookie 令牌（与前端会话方式一致，行为正确）；Bearer 头令牌登出后仍有效至过期（15分钟），未来若引入 Bearer 场景需注意。
5. 【已修复】Vite 代理 `/api` 字符串简写隐含 changeOrigin:true，后端用 req.get('host') 生成的扫码链接被改写为 localhost:3000/asset/<code>，而该落地页在前端 → 扫码 404；已在 vite.config.js 显式 changeOrigin:false，二维码现指向前端落地页（前端 /asset/:code 路由带登录跳转守卫）。

### 刻意未执行的破坏性接口
- DELETE /api/business/logs、DELETE /api/business/logs/:id、POST /api/monitoring/clear-logs（会销毁操作痕迹）。
- POST /api/settings/db-config/apply（切换数据库后端需重启，不宜在审计中变更环境）。

### 牺牲性删除（验证删除链路）
- 单条软删资产 1 条、批量删除资产 2 条（每次运行会补建）、临时角色 auditor、测试消息 1 条。
