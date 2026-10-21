# 工程化指南

> 本文档说明项目的工程化基础设施、CI/CD 流水线、代码规范、依赖治理等标准化流程。

## 目录

- [环境要求](#环境要求)
- [开发工作流](#开发工作流)
- [提交规范 (Conventional Commits)](#提交规范-conventional-commits)
- [CI/CD 流水线](#cicd-流水线)
- [依赖治理](#依赖治理)
- [日志管理](#日志管理)
- [备份策略](#备份策略)
- [性能基准](#性能基准)
- [故障排查](#故障排查)

---

## 环境要求

### 开发环境

- **Node.js** ≥ 18.0.0 (已配置 `.nvmrc`)
- **npm** ≥ 9.x 或 pnpm ≥ 8.x
- **Git** ≥ 2.30.0

### 生产环境

- **Node.js** 20 LTS (推荐)
- **PM2** ≥ 5.x 或 Docker ≥ 20.10
- **Nginx** ≥ 1.20 (反向代理选项)

---

## 开发工作流

### 分支模型

```
main          → 生产分支，带 Release Tag (v1.x.x)
develop       → 开发分支，日常 PR 合并目标
feature/*     → 特性分支，从 develop 派生
hotfix/*      → 紧急修复分支，从 main 派生
release/*     → 预发布分支，从 develop 派生
```

### 典型开发流程

```bash
# 1. 拉取最新 develop
git checkout develop
git pull origin develop

# 2. 创建特性分支
git checkout -b feature/xxx-description

# 3. 开发 + 本地测试
cd backend && npm test
cd ../frontend && npm test

# 4. 提交 (必须符合 Conventional Commits)
git add .
git commit -m "feat: add xxx feature with TDD coverage"

# 5. 推送到远程并创建 PR
git push origin feature/xxx-description
# 在 GitHub 创建 PR → develop → 触发 CI → Code Review → Merge
```

---

## 提交规范 (Conventional Commits)

### 格式规范

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

### Type 列表

| Type | 说明 | Version Bump |
|------|------|-------------|
| `feat` | 新功能 | minor (x.1.0) |
| `fix` | Bug 修复 | patch (x.x.1) |
| `docs` | 文档变更 | none |
| `refactor` | 代码重构（无功能变化） | none |
| `perf` | 性能优化 | none |
| `test` | 测试相关 | none |
| `chore` | 构建/工具/依赖 | none |

### Scope 示例

| Scope | 对应模块 |
|-------|---------|
| `auth` | 认证授权 (`src/routes/auth.js`, `src/middleware/*.js`) |
| `assets` | 资产管理 (`src/routes/assets.js`, `src/services/AssetService.js`) |
| `ci` | GitHub Actions 工作流 (`.github/workflows/*.yml`) |
| `db` | 数据库逻辑 (`src/db.js`, `src/init.js`) |
| `release` | 发布流程 (`CHANGELOG.md`, versioning) |

### 错误示范 ❌

```
Updated files
Fixed a bug
WIP
```

### 正确示范 ✅

```
feat(assets): add batch import from Excel with validation
fix(auth): prevent brute-force login attempts after 5 failures
refactor(services): extract BaseCRUD with 40% code reduction
```

---

## CI/CD 流水线

### GitHub Actions Workflow

#### CI Pipeline (PR/Push to develop)

位置：[`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

**触发条件**: PR 或 push 到 develop 分支

**执行步骤**:

1. Checkout code
2. Setup Node.js 20.x
3. 安装前后端依赖 (`npm ci`)
4. 运行单元测试 (backend tests/ + frontend __tests__/)
5. Lint 检查 (如配置 eslint/prettier)
6. 构建前端 (`npm run build`)
7. 上传 artifact: frontend/dist/ (用于预览)

#### Release Pipeline (Push to main + Tag)

位置：[`.github/workflows/release.yml`](../.github/workflows/release.yml)

**触发条件**: 向 main 分支推送带有版本标签的 tag (v*.*.*)

**执行步骤**:

1. Checkout code
2. 验证语义化版本号格式 ( vX.Y.Z )
3. 运行完整测试套件 (与 CI 相同)
4. 构建前端 dist
5. 创建 ZIP 压缩包：`device-asset-system-vX.Y.Z.zip`
6. 自动生成 GitHub Release (提取 CHANGELOG.md 内容)
7. 上传 release artifact 作为附件

---

## 依赖治理

### 核心原则

1. **零已知漏洞**: 运行 `npm audit` 必须返回 0 漏洞
2. **锁定版本**: `package-lock.json` 必须纳入版本管理
3. **定期审计**: 每周运行 `npm outdated` 和 `npm audit`
4. **优先 MIT/Apache-2.0**: 避免 copyleft 许可 (GPL) 污染

### 关键依赖清单

#### 后端核心

| 依赖 | 版本 | 用途 | 维护状态 |
|------|------|------|---------|
| express | 4.x | Web 框架 | Active |
| better-sqlite3 | 11.x | SQLite 驱动 | Active |
| jsonwebtoken | 9.x | JWT 认证 | Active |
| bcryptjs | 2.x | 密码哈希 | Active |
| exceljs | 4.x | Excel 读写 | Active |

#### 前端核心

| 依赖 | 版本 | 用途 | 维护状态 |
|------|------|------|---------|
| vue | 3.x | UI 框架 | Active |
| element-plus | 2.x | UI 组件库 | Active |
| vite | 5.x | 构建工具 | Active |

### 依赖升级策略

#### 安全补丁（紧急）

- 发现 CVE/安全公告后立即升级
- 升级后运行 `npm audit` 验证
- 更新 `CHANGELOG.md` 的 Security 章节

#### 次要版本（定期）

- 每月第一周审查 `npm outdated` 输出
- 优先升级依赖的安全修复子版本
- 测试回归后再合并

#### 主版本（谨慎）

- 需要充分的兼容性测试
- 更新所有使用该依赖的代码
- 发布说明中明确 Breaking Changes

---

## 日志管理

### 日志分级

| 级别 | 说明 | 存储位置 | 保留期 |
|------|------|---------|--------|
| `info` | 一般信息（登录、关键操作） | `logs/info-YYYY-MM-DD.log` | 30 天 |
| `warn` | 警告（慢查询、权限拒绝） | `logs/warn-YYYY-MM-DD.log` | 90 天 |
| `error` | 错误（异常、崩溃） | `logs/error-YYYY-MM-DD.log` | 永久归档 |

### 日志轮转策略

- **按日期分文件**: 每天新建一个日志文件
- **自动清理脚本**: 建议在 Crontab 中添加：

```bash
# Linux/macOS
0 0 * * * find /var/www/backend/logs -name "*.log" -mtime +30 -delete
```

### 敏感信息脱敏

- 密码、JWT token 等必须掩码处理（如 `***`）
- IP 地址需匿名化（保留前三段，末段变 0）

---

## 备份策略

### SQLite 备份

- **在线热备**: `better-sqlite3` 支持 WAL 模式，可通过 `VACUUM INTO` 实现零停机备份
- **备份路径**: `backend/data/backups/`
- **频率**: 生产环境每日凌晨 2 点自动备份
- **保留策略**: 最近 7 天每日备份，月度归档保留 1 年

### 附件备份

`uploads/` 目录（图片、Excel 导入导出文件）需随数据库同步备份到异地存储（如 S3/OSS）

---

## 性能基准

### 接口响应时间（P95）

| 接口类型 | 目标延迟 | 阈值告警 |
|---------|---------|---------|
| 认证接口 (login) | < 100ms | > 300ms |
| CRUD 查询 (GET /assets) | < 200ms | > 500ms |
| 批量操作 (POST /assets/batch) | < 1s | > 2s |
| 报表统计 (GET /reports/summary) | < 500ms | > 1s |

### 并发能力

- **设计目标**: 100 并发用户，系统稳定运行
- **压力测试工具**: Locust/JMeter (待添加测试脚本)

---

## 故障排查

### 常见问题速查

#### Q1: CI 构建失败？

```bash
# 检查点：
1. npm install 是否超时？→ 尝试国内镜像（taobao.org）
2. 测试用例失败？→ 运行本地测试复现
3. 前端构建报错？→ 检查 Vite 配置和 TS 类型
```

#### Q2: 生产环境启动失败？

```bash
# 检查顺序：
1. node --version (必须≥18)
2. pm2 list (查看进程状态)
3. pm2 logs asset-system (查看错误堆栈)
4. backend/data/asset.db 权限 (chmod 755)
```

#### Q3: 数据库 locked 错误？

```bash
# 解决方案：
1. 停止所有访问该 DB 的进程
2. 执行 VACUUM（整理索引）
3. 启用 WAL 模式（.wal 文件提升并发）
```

---

*本文档持续更新，最后修订：2026-10-21*
