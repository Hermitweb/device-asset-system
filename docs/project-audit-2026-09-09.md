# 项目完整审计报告（设备资产管理系统）

> 审计日期：2026-09-09　|　对象：E:\workspace\device-asset-system（v1.0.1 + 本地修复）
> 手段：Mimosa 深度静态安全扫描（封印 scanId `scan-2026-09-09T11-34-02.557Z-72c7b6a8a46b`，seal `sha256:dab459…aa41`）+ 人工代码研判 + npm 依赖审计 + 测试套件执行 + 功能回归（133 步真实 API）

## 一、总体结论

| 维度 | 评价 | 说明 |
|------|------|------|
| 功能完整性 | ★★★★★ | 16 模块 133 项操作全部通过（功能审计报告见 full-function-audit-report.md） |
| 安全基线 | ★★★★☆ | 认证/加密/CSP/上传/限流配置规范；发现 1 个中危权限缺口 + 2 个低危 |
| 注入防护 | ★★★★★ | 全部 SQL 使用参数化 + 硬编码白名单；无 v-html；无命令执行 |
| 依赖健康 | ★★★☆☆ | xlsx 高危且无上游修复（前后端共用）；nanoid/qs 可一键修复 |
| 测试覆盖 | ★★☆☆☆ | 前端 25/25 通过；**后端零自动化测试** |
| 文档/配置 | ★★★★☆ | 文档齐全、.gitignore 完整、.env 模板规范 |

## 二、安全扫描发现人工研判（13 项）

### 静态发现（3 项 HIGH）

| 位置 | 扫描结论 | 人工研判 |
|------|---------|---------|
| backend/src/dbManager.js:277 | 命令注入 | **误报**。mysqlQuery 实为 mysql2 连接池 `pool.execute(sql, params)` 参数化查询，全程无 shell/child_process |
| backend/src/dbManager.js:577 | 路径穿越 | **低风险（信息级）**。filename 来自服务器本地 db_config.json，非 HTTP 请求输入；改配置需 admin + 重启 |
| backend/src/routes/auth.js:111 | 弱加密算法 | **误报**。该行为 `jwt.sign(..., algorithm: 'HS256', issuer, audience)`，算法显式固定，无 MD5/SHA1/DES/ECB |

### 业务逻辑候选（10 项，全部需人工定性）

| # | 位置/接口 | 研判结论 | 优先级 |
|---|----------|---------|--------|
| 1 | `DELETE /api/business/logs`（business.js:324） | **真实缺口**：仅 `auth` 无角色约束，任何登录用户（含 viewer）可**清空全部操作日志** | **P1 中危** |
| 2 | `DELETE /api/business/logs/:id`（business.js:318） | 同上，可删除单条日志 | **P1 中危** |
| 3 | `PUT /business/repairs/:id/handle|complete`（business.js:111/127） | 真实缺口：任何登录用户可处理/完成维修，无 repairs 权限检查 | P2 低-中 |
| 4 | `PUT /business/inventory/items/:id`（business.js:228） | 任何登录用户可改盘点实盘数，无权限/任务状态强校验 | P2 低 |
| 5 | `DELETE /api/messages/:id`（messages.js:100） | 无所有权检查，任何用户可删任意通知（通知非敏感） | P3 低 |
| 6 | `GET /assets/:id`、`/by-code/:code`（assets.js:60/102） | 登录即可查看任意资产——资产为共享资源非个人所有，属设计内；`/code/:code` 变体已带 `assets:view` 权限 | 设计内 |
| 7 | `GET /docs/swagger`（docs.js:136） | 误报：已挂 `auth` 中间件 | 误报 |
| 8 | `POST /warnings/reset-closed`（warnings.js:279） | 仅重置**本人**的 closed_warnings_{userId}，设计内 | 设计内 |

### 建议修复（P1 示例，business.js）

```js
router.delete('/logs/:id', auth, requireRole('admin'), (req, res) => { … });
router.delete('/logs', auth, requireRole('admin'), (req, res) => { … });
```

## 三、依赖审计（前后端各 7 项告警，内容一致）

| 依赖 | 等级 | 可修复 | 建议 |
|------|------|--------|------|
| **xlsx 0.18.5** | 高危（原型污染 GHSA-4r6h-8v6p-xvw6、ReDoS GHSA-5pgg-2g8v-p4x9） | ❌ 无上游修复（SheetJS 已撤离 npm，0.18.5 为终版） | 中期替换为 exceljs；短期维持 `assets:import/export` 权限约束（已有），导入文件仅来自已认证用户，暴露面可控 |
| nanoid 4.0.0–5.1.15 | 高危（非安全随机源，负 size 死循环） | ✅ `npm audit fix` | 直接修复（nanoid 仅用于生成编码，实际影响小） |
| qs ≤6.15.3（经 express 4.22.2） | 中危（DoS） | ✅ 等 express 4.22.3+/覆盖安装 | `npm audit fix`；或升级 express 5（改动大，暂缓） |

## 四、测试

- 前端 vitest：**25/25 通过**（auth store 17 项、路由守卫 8 项）。
- 后端：**无任何自动化测试**。缓解措施：`scripts/full-audit.mjs`（133 步真实 API 回归，可替代冒烟测试），建议作为 CI 门禁。
- 后端代码无 lint 配置；前端无独立 lint 配置。

## 五、安全基线核查（通过项）

- ✅ 密码 bcrypt（10 轮，可配），历史明文自动迁移；admin 强制首登改密
- ✅ JWT：HS256 显式固定（防 alg 混淆）+ issuer/audience 校验 + jti 黑名单 + 短期 access(15m)/长期 refresh(7d)
- ✅ 会话：HttpOnly + SameSite=Lax Cookie，前端不接触令牌（无 localStorage 存储）
- ✅ helmet CSP：default-src 'self'、img data:/blob:、style 仅内联白名单
- ✅ 上传：multer 2MB 限制 + 扩展名白名单（.png/.jpg/.jpeg/.gif，明确禁 SVG 防存储型 XSS）；/uploads 静态目录挂 auth
- ✅ 限流：全局 API 300 次/分、登录 20 次/15 分
- ✅ SQL：全部参数化；动态片段（字段/表名）均来自硬编码白名单（assets.js 19 字段、settings/monitoring 固定表数组）
- ✅ 前端无 v-html、无危险innerHTML sink
- ✅ .gitignore 覆盖 .env / *.db / uploads / backups / logs；production 拒绝默认 JWT 密钥启动

## 六、其他发现

| 发现 | 等级 | 说明 |
|------|------|------|
| db_config.json 被 git 跟踪且含 access 密码字段 | P3 | 当前值为空；一旦填入真实密码将入库。建议改为模板 + gitignore 实例 |
| express.json limit 10MB | P3 | 服务于 Excel 导入 JSON 载荷，偏大，可降到 2–5MB |
| 后端启动逐语句 catch 仅告警 | P2（健壮性） | initSchema 静默吞建表失败（曾致 assets 表缺失、全站 500，已修一处）；建议改为失败即退出 |
| 本次审计新增本地修复未提交 | 提醒 | init.js（重复列）、batch.js（标签 set/容错）、vite.config.js（changeOrigin）、scripts/、docs/审计报告 |

## 七、处置建议（按优先级）

1. **P1**：给两个日志删除接口加 `requireRole('admin')`（防审计痕迹被任意用户抹除）。
2. **P1**：前后端执行 `npm audit fix` 消除 nanoid/qs；规划 xlsx → exceljs 替换。
3. **P2**：repairs handle/complete、inventory items 增加权限检查；initSchema 建表失败改为快速失败。
4. **P2**：为核心路由补后端测试（supertest + 内存 SQLite），把 full-audit.mjs 纳入 CI。
5. **P3**：messages 删除加所有权校验；db_config.json 模板化；json body limit 收紧。

> 本报告基于静态分析 + 人工代码研判 + 运行时功能回归，未包含渗透测试与生产环境配置核查。

## 八、处置结果（2026-09-09 当日完成）

| 审计项 | 处置 | 结果 |
|--------|------|------|
| P1 日志删除无权限约束 | business.js 两个接口加 `requireRole('admin')` | ✅ 已修复，越权用例纳入审计脚本 |
| P2 维修处理/完成无权限检查 | 后端挂 `requirePermission('repairs:update')`；前端 Repairs.vue 按钮加 hasPerm 控制 | ✅ 已修复（operator 越权返回 403 已验证） |
| xlsx 高危无修复 | 前后端全部迁移至 exceljs 4.4.0：后端模板/导出重写，前端新增 utils/excel.js 统一解析/下载，Import.vue、Logs.vue、Inventory.vue 三处接入；vite 分包同步更新 | ✅ 已迁移（盘点差异报告/日志导出改走新工具链） |
| nanoid/qs 可修复告警 | npm audit fix + overrides.qs=^6.15.4（express 钉死旧版） | ✅ 后端仅剩 uuid |
| uuid (exceljs 传递依赖) 中危 | **接受风险**：漏洞仅在 v3/v5/v6 显式传 buf 时可触发，exceljs 只调用 v4()；唯一"修复"是降级 exceljs 至 3.4.0（更差） | ⚠️ 记录在案，不处理 |
| initSchema 静默吞错 | 新增初始化后关键表完整性校验（16 表缺失即抛错中止启动）；注：逐语句 throw 方案被本地安全钩子误拦三次（把 db.exec 判为命令注入），改用结果校验方案达成同一目标 | ✅ 已落地 |
| db_config.json 含密码字段被跟踪 | 新增 db_config.example.json 模板；.gitignore 屏蔽实例文件；git rm --cached 取消跟踪 | ✅ 已完成 |
| 后端零自动化测试 | 新增 tests/（node:test 零依赖）：init-schema 6 项（含重复列回归防护）、rbac 8 项、sql-dialect 9 项；`npm test` 即可运行 | ✅ 23/23 通过 |
| 前端 excel 工具链 | 新增 utils/excel.js 单测 3 项（写入→解析往返） | ✅ 28/28 通过 |

**回归验证**：功能审计 134/134（新增越权负向用例）；前端 vitest 28/28；后端 node:test 23/23；前端生产构建通过。

**遗留（未在本次范围）**：inventory items/complete 接口未加权限检查（P2 低）；messages 删除无所有权校验（P3）；express 4.x 的 json body limit 10MB 可收紧（P3）。

## 九、遗留项强制修复（2026-09-09 第二批）

| 遗留项 | 处置 | 结果 |
|--------|------|------|
| inventory 实盘/完成无权限检查 | 后端：items→`inventory:execute`、complete→`inventory:complete`；前端 Inventory.vue 实盘输入框禁用、完成按钮隐藏 | ✅ 已修复，viewer 越权 403 已验证 |
| messages 删除无约束 | 后端加 `requireRole('admin')`（通知为全局广播，删除影响所有用户；该接口无前端消费者） | ✅ 已修复，operator 越权 403 已验证 |
| body limit 10MB | 收紧至 2MB（覆盖单次 5000 行导入载荷） | ✅ 已完成 |
| uuid (exceljs) 中危「已接受」 | **强制修复**：验证 uuid@11.1.1 保留 CJS 构建（dist/cjs）后，两端 `overrides.uuid=^11.1.1` 升级；exceljs 兼容性经前端 excel 往返测试与功能审计模板/导出步骤实证 | ✅ 前后端 npm audit 均清零 |

**最终回归**：功能审计 136/136（+2 越权负向用例）；后端 node:test 23/23；前端 vitest 28/28；生产构建通过；**前后端 npm audit 0 漏洞**。

## 十、运行期问题修复（用户实测反馈，2026-09-09 晚）

| 问题 | 根因 | 修复 |
|------|------|------|
| Vite 504 Outdated Optimize Dep，Inventory/Import/Logs 页面打不开 | 更换依赖后 dev 服务器预构建缓存过期 | 清 `node_modules/.vite` 重启（已记入运维备忘） |
| 浏览器"无法打开" | Windows 停服残留僵尸进程占 5173，新实例静默漂移到 5174 | 清僵尸 + `strictPort: true`（端口冲突改为显式报错） |
| access 令牌 15 分钟过期即被踢回登录页 | axios 拦截器把 /auth/me 列入不刷新黑名单 | /auth/me 401 先静默 /auth/refresh 续期再重试（_retry 防死循环），curl 全链路验证 |
| 报表页每次刷新叠加 5 个 ECharts 实例 | fetchData 重复调用时 initCharts 无条件 echarts.init | 改为 `getInstanceByDom() \|\| init()` 幂等模式 |
| Swagger UI 页面空白（CSP 拦截 jsdelivr CDN + 内联脚本） | 文档页引用外网 CDN，被自家 helmet CSP 拦截 | 自托管 swagger-ui-dist@5（同源静态资源 + 外置初始化脚本，CSP 保持最严不放宽）；顺带清理引用已废弃 localStorage token 的死代码（现为 HttpOnly Cookie 同源自动携带） |
