# 工业级标准化升级方案

> **Version:** v1.3.0  
> **Created:** 2026-10-22  
> **Status:** ✅ Approved by User  
> **Scope:** Engineering Quality + Performance Testing + E2E Testing + UI/UX Optimization + TypeScript Migration

---

## 目录

1. [目标与范围](#目标与范围)
2. [技术架构总览](#技术架构总览)
3. [工程化规范体系](#工程化规范体系)
4. [TypeScript 迁移策略](#typescript 迁移策略)
5. [性能测试框架](#性能测试框架)
6. [贯通测试方案](#贯通测试方案)
7. [UI/UX 优化标准](#uiux-优化标准)
8. [并行推进计划](#并行推进计划)
9. [验收标准](#验收标准)

---

## 1. 目标与范围

### 1.1 核心目标

**工业级标准定义：**
- ✅ 代码质量：ESLint/Prettier强制门禁，CI 流水线通过率≥95%
- ✅ 性能达标：500 并发下 P95 < 500ms，QPS > 500
- ✅ 测试覆盖：单元测试 ≥80%，E2E 关键流程 100% 覆盖
- ✅ UI 体验：全平台响应式 (PC/Tablet/Mobile),WCAG AA 对比度标准
- ✅ 类型安全：100% TypeScript 迁移零 JavaScript 残留

### 1.2 范围边界

**包含 (In-Scope):**
- 前后端全面 TypeScript 改造
- ESLint/Prettier规则配置+CI 门禁集成
- k6压测脚本编写+基准线建立
- Playwright E2E测试框架搭建
- Element Plus组件库规范化使用
- 8px 网格间距系统设计
- 响应式断点适配 (1200px/768px/375px)

**排除 (Out-of-Scope):**
- 第三方监控工具接入 (Sentry/Datadog 等)
- 数据库迁移到 PostgreSQL/MySQL(保持 SQLite)
- Redis缓存层引入（暂不需要）

---

## 2. 技术架构总览

```
┌───────────────────────────────────────────────────────┐
│                  Client Layer                         │
│  ┌───────────────────────────────────────────────┐   │
│  │        Frontend (Vue 3 + TypeScript)          │   │
│  │  - Composition API + <script setup lang="ts"> │   │
│  │  - Element Plus (标准化组件库)                 │   │
│  │  - ECharts (数据可视化)                       │   │
│  │  - Axios (HTTP Client + Interceptors)         │   │
│  │  - Responsive Layout System                   │   │
│  └─────────────────┬─────────────────────────────┘   │
└─────────────────────┼─────────────────────────────────┘
                      │ HTTPS / HTTP
                      ▼
┌───────────────────────────────────────────────────────┐
│              API Gateway Layer                        │
│  - Nginx Reverse Proxy (生产环境)                     │
│  - Rate Limiting (限流)                               │
│  - CORS 配置                                          │
└─────────────────────┬─────────────────────────────────┘
                      │ RESTful API (/api/v1/*)
                      ▼
┌───────────────────────────────────────────────────────┐
│             Backend (Node.js + TypeScript)            │
│  ┌────────────────┐  ┌────────────────┐              │
│  │  JWT Auth      │  │  RBAC Guard    │              │
│  │  Middleware    │  │  requirePerm() │              │
│  └────────┬───────┘  └────────┬───────┘              │
│           └────────┬───────────┘                      │
│                    ▼                                   │
│       Services Layer (Type-Safe Logic)                │
│  - AssetService, DepartmentService, etc.              │
│  - BaseCRUD generic operations                        │
│                    │                                   │
│                    ▼                                   │
│          SQLite Database (唯一存储)                     │
│  - better-sqlite3 driver                              │
│  - WAL mode for concurrency                           │
│  - Indexed optimization                               │
└───────────────────────────────────────────────────────┘
```

---

## 3. 工程化规范体系

### 3.1 ESLint + Prettier 配置

#### **前端 `.eslintrc.cjs`**
```javascript
module.exports = {
  root: true,
  env: { browser: true, es2021: true },
  extends: [
    'eslint:recommended',
    'plugin:vue/vue3-recommended',
    'plugin:@typescript-eslint/recommended',
  ],
  parser: 'vue-eslint-parser',
  parserOptions: {
    ecmaVersion: 2021,
    sourceType: 'module',
    parser: '@typescript-eslint/parser',
  },
  rules: {
    // 错误级别
    'no-console': ['error', { allow: ['warn', 'error'] }],
    'no-debugger': 'error',
    
    // TypeScript 严格模式
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/explicit-function-return-type': ['warn'],
    
    // Vue 规则
    'vue/multi-word-component-names': ['warn', { ignores: ['App'] }],
    'vue/no-unused-vars': 'error',
  }
}
```

#### **后端 `.eslintrc.json`**
```json
{
  "env": { "node": true, "es2021": true },
  "parser": "@typescript-eslint/parser",
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended"
  ],
  "rules": {
    "@typescript-eslint/no-unused-vars": ["error"],
    "@typescript-eslint/no-explicit-any": "warn"
  }
}
```

#### **Prettier `.prettierrc`**
```json
{
  "semi": false,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100,
  "bracketSameLine": true
}
```

### 3.2 CI 门禁集成

`.github/workflows/ci.yml`增强版：
```yaml
name: CI Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  build-test-lint:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v4
      
      - name: Setup Node.js 20.x
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      
      # ===== 前端 =====
      - name: Install frontend deps
        working-directory: ./frontend
        run: npm ci
      
      - name: Run ESLint (Frontend)
        working-directory: ./frontend
        run: npx eslint src/**/*.{vue,ts,js} --max-warnings=0
      
      - name: Run Prettier Check (Frontend)
        working-directory: ./frontend
        run: npx prettier --check "src/**/*.{vue,ts,js,json}"
      
      - name: TypeScript Check (Frontend)
        working-directory: ./frontend
        run: npm run type-check
      
      - name: Run Unit Tests (Frontend)
        working-directory: ./frontend
        run: npm test
      
      - name: Build Frontend
        working-directory: ./frontend
        run: npm run build
      
      # ===== 后端 =====
      - name: Install backend deps
        working-directory: ./backend
        run: npm ci
      
      - name: Run ESLint (Backend)
        working-directory: ./backend
        run: npx eslint src/**/*.{ts,js} --max-warnings=0
      
      - name: TypeScript Check (Backend)
        working-directory: ./backend
        run: npm run type-check
      
      - name: Run Unit Tests (Backend)
        working-directory: ./backend
        run: npm test
      
      # ===== 失败门槛 =====
      - name: Fail if any step fails
        if: failure()
        run: exit 1
```

**门禁规则：**
- ❌ ESLint 报错 → PR拒绝合并
- ❌ Prettier格式不一致→PR要求修正
- ❌ TypeScript类型错误 → PR拒绝
- ❌ 单元测试覆盖率<80% → 警告但不阻断

---

## 4. TypeScript 迁移策略

### 4.1 迁移路线图

**Phase 1: 基础设施搭建 (第 1 周)**
```bash
# 安装依赖
cd backend && npm install -D typescript @types/node ts-node
cd frontend && npm install -D @vue/tsconfig @types/node

# 初始化配置
cd backend && npx tsc --init
cd frontend && npx vue-tsc --init
```

**Phase 2: 渐进式迁移 (第 2-3 周)**
采用 **"先写新后改旧"** 策略：
- 新增文件全部使用 .ts/.tsx/.vue 语法
- 存量文件逐步重命名为.tsx/.vue 并修复类型
- 每阶段提交单独 PR，确保可回滚

**Phase 3: 全面清理 (第 4 周)**
- 删除所有.js/.jsx 残留文件
- 运行 `npm run type-check` 验证零 errors

### 4.2 类型定义规范

**共享类型 (`shared/types/index.ts`):**
```typescript
// 用户角色枚举
export enum UserRole {
  ADMINISTRATOR = 'administrator',
  ASSET_MANAGER = 'asset_manager',
  OPERATOR = 'operator',
  VIEWER = 'viewer'
}

// 资产状态枚举
export enum AssetStatus {
  AVAILABLE = 'available',
  ASSIGNED = 'assigned',
  REPAIRING = 'repairing',
  TRANSFERRING = 'transferring',
  SCRAPPED = 'scrapped'
}

// 通用响应结构
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  total?: number;
  page?: number;
  pageSize?: number;
}

// API请求参数接口
export interface PaginationParams {
  page?: number;
  page_size?: number;
  sort_by?: string;
  order?: 'asc' | 'desc';
}
```

**API层类型隔离 (`backend/src/api/types.ts`):**
```typescript
import { z } from 'zod'; // Zod 用于运行时验证

// 资产创建请求体 Schema
export const CreateAssetSchema = z.object({
  asset_code: z.string().min(1, '资产编码必填'),
  asset_name: z.string().min(1, '资产名称必填'),
  category_id: z.number().positive('分类 ID 必须为正数'),
  department_id: z.number().positive('部门 ID 必须为正数'),
  location_id: z.number().optional(),
  supplier_id: z.number().optional(),
  purchase_date: z.string().date(),
  price: z.number().positive('价格必须为正数'),
  remark: z.string().optional()
});

// TypeScript 类型推断
export type CreateAssetDTO = z.infer<typeof CreateAssetSchema>;
```

---

## 5. 性能测试框架

### 5.1 k6 压测脚本架构

**位置:** `tests/performance/k6/`

**核心脚本示例:**
```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';
import { rateSum, rateMin, rateMax } from 'k6/metrics';

// 自定义性能指标
const p95Latency = new rateSum('p95_latency');
const p99Latency = new rateSum('p99_latency');

export const options = {
  scenarios: {
    production_load: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '2m', target: 100 },   // ramp up to 100 users
        { duration: '5m', target: 500 },   // reach peak 500 users
        { duration: '3m', target: 500 },   // hold peak
        { duration: '2m', target: 0 },     // ramp down
      ],
      gracefulStop: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<800'], // SLA 标准
    failures: ['rate==0'] // 无失败请求
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export function handleSummary(data) {
  return {
    'performance-report.json': JSON.stringify(data.metrics, null, 2),
  };
}

// 登录场景测试
export default function () {
  const loginPayload = JSON.stringify({
    username: 'admin',
    password: 'admin123'
  });

  const params = {
    headers: { 'Content-Type': 'application/json' },
  };

  const res = http.post(`${BASE_URL}/api/auth/login`, loginPayload, params);
  
  const checks = {
    'Status is 200': (r) => r.status === 200,
    'Response time < 500ms': (r) => r.timings.duration < 500,
    'Token received': (r) => r.json('token') !== undefined,
  };

  check(res, checks);
  sleep(1);
}
```

### 5.2 压测场景矩阵

| 场景 | VU数量 | 持续时间 | 预期结果 |
|------|--------|---------|---------|
| 登录压力 | 100 | 5min | P95 < 300ms |
| 资产查询 | 200 | 10min | P95 < 400ms |
| 批量导入 | 50 | 2min | 成功率 100% |
| 报表统计 | 100 | 5min | P95 < 800ms |
| 混合负载 | 500 | 15min | 吞吐量>500 QPS |

---

## 6. 贯通测试方案

### 6.1 Playwright E2E框架

**位置:** `frontend/playwright/`

**测试用例矩阵:**
```typescript
// e2e/login.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Authentication Flow', () => {
  test('successful login with valid credentials', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name=username]', 'admin');
    await page.fill('input[name=password]', 'admin123');
    await page.click('button[type=submit]');
    
    await expect(page.locator('.dashboard')).toBeVisible();
    await expect(page).toHaveURL('/dashboard');
  });
  
  test('failed login with invalid password', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[name=username]', 'admin');
    await page.fill('input[name=password]', 'wrong_password');
    await page.click('button[type=submit]');
    
    await expect(page.locator('.el-message--error')).toBeVisible();
  });
});

// e2e/asset-lifecycle.spec.ts
test.describe('Asset Lifecycle Management', () => {
  test('complete lifecycle flow', async ({ page }) => {
    // 1. 登录
    await loginAsAdmin(page);
    
    // 2. 登记资产
    await page.goto('/assets/create');
    await fillAssetForm({
      asset_code: 'TEST001',
      asset_name: 'Test Laptop',
      ...
    });
    await page.click('button[data-testid="save-button"]');
    await expect(page.locator('.el-message')).toContainText('成功');
    
    // 3. 发起调拨
    await page.goto('/assets/TEST001');
    await page.click('button:text("调拨")');
    await selectDepartment('IT Dept');
    await submitTransferRequest();
    
    // 4. 审批调拨 (不同账号)
    await loginAsApprover(page);
    await page.goto('/approvals');
    await approveTransfer('TEST001');
    
    // 5. 验证最终状态
    await page.goto('/assets/TEST001');
    await expect(page.locator('.status-badge')).toContainText('已调拨');
  });
});
```

### 6.2 自动化触发策略

```yaml
# .github/workflows/e2e.yml
name: E2E Tests

on:
  schedule:
    - cron: '0 2 * * *'  # 每日凌晨 2 点自动执行
  workflow_dispatch:     # 支持手动触发

jobs:
  playwright:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: cd frontend && npm ci
      - run: cd frontend && npx playwright install
      - run: cd frontend && npm run test:e2e
      
      - name: Upload Test Results
        uses: actions/upload-artifact@v3
        if: always()
        with:
          name: playwright-report
          path: frontend/playwright-report/
```

---

## 7. UI/UX 优化标准

### 7.1 设计规范 Token 系统

**`frontend/src/styles/design-tokens.css`:**
```css
:root {
  /* 颜色系统 */
  --primary-color: #409EFF;
  --success-color: #67C23A;
  --warning-color: #E6A23C;
  --danger-color: #F56C6C;
  --info-color: #909399;
  
  /* 灰度色阶 */
  --text-primary: #303133;
  --text-regular: #606266;
  --text-secondary: #909399;
  --text-placeholder: #C0C4CC;
  
  /* 间距系统 (8px 网格) */
  --spacing-xs: 4px;      /* 半格*/
  --spacing-sm: 8px;      /* 1 格*/
  --spacing-md: 16px;     /* 2 格*/
  --spacing-lg: 24px;     /* 3 格*/
  --spacing-xl: 32px;     /* 4 格 */
  
  /* 圆角半径 */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  
  /* 字体大小 */
  --font-size-xs: 12px;
  --font-size-sm: 14px;
  --font-size-base: 16px;
  --font-size-lg: 18px;
  --font-size-xl: 20px;
  --font-size-xxl: 24px;
  
  /* 阴影 */
  --shadow-sm: 0 2px 8px rgba(0,0,0,0.1);
  --shadow-md: 0 4px 16px rgba(0,0,0,0.15);
  --shadow-lg: 0 8px 24px rgba(0,0,0,0.2);
}
```

### 7.2 响应式断点系统

```scss
// 媒体查询变量
$breakpoint-pc: 1200px;
$breakpoint-tablet: 768px;
$breakpoint-mobile: 375px;

// 布局自适应逻辑
@mixin pc-only {
  @media (min-width: #{$breakpoint-pc}) {
    @content;
  }
}

@mixin tablet-mobile {
  @media (max-width: ($breakpoint-pc - 1)) {
    @content;
  }
}

@mixin mobile-only {
  @media (max-width: (#{$breakpoint-tablet} - 1)) {
    @content;
  }
}
```

**主布局组件示例:**
```vue
<!-- MainLayout.vue -->
<template>
  <el-container class="app-layout">
    <!-- 侧边栏：PC 显示全尺寸，Tablet 折叠图标，Mobile 底部导航替代 -->
    <el-aside :class="[layoutClass, sideBarClass]" width="256px">
      <nav-menu />
    </el-aside>
    
    <el-container>
      <el-header class="top-header">顶部导航</el-header>
      
      <el-main class="page-content">
        <!-- 内容区域：Grid 布局根据屏幕宽度调整列数 -->
        <div class="grid-container">
          <slot />
        </div>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useWindowSize } from '@vueuse/core';

const { width } = useWindowSize();

const layoutClass = computed(() => {
  if (width.value >= 1200) return 'layout-desktop';
  if (width.value >= 768) return 'layout-tablet';
  return 'layout-mobile';
});
</script>

<style scoped lang="scss">
.app-layout {
  height: 100vh;
  
  &.layout-desktop {
    .side-bar {
      width: 256px !important;
      transition: all 0.3s ease;
    }
  }
  
  &.layout-tablet {
    .side-bar {
      width: 64px !important;
      // 仅显示图标，隐藏文字
    }
  }
  
  &.layout-mobile {
    .side-bar {
      position: fixed;
      bottom: 0;
      width: 100%;
      height: 60px;
      // 转换为底部导航栏
    }
  }
}
</style>
```

### 7.3 视觉回归测试

**Storybook 配置:**
```javascript
// frontend/.storybook/main.js
module.exports = {
  stories: ['../src/**/*.stories.@(js|jsx|ts|tsx|vue)'],
  addons: [
    '@storybook/addon-links',
    '@storybook/addon-essentials',
    '@percy/storybook',  // 视觉回归检测插件
  ],
  framework: {
    name: '@storybook/vue3-vite',
    options: {}
  },
  docs: {
    autodocs: 'tag'
  }
};
```

---

## 8. 并行推进计划

### 8.1 分组任务分配

| 组别 | 负责人 | 任务清单 | 周期 |
|------|--------|---------|------|
| **后端工程化组** | Backend Team | 
| -  TypeScript 迁移 (backend/) |
| -  ESLint/Prettier 规则配置 |
| -  k6压测脚本编写 |
| -  Zod DTO 验证器封装 |
| 3 周 |
| **前端工程化组** | Frontend Team |
| -  Vue3 TypeScript 模板配置 |
| -  Design Tokens 系统集成 |
| -  响应式布局组件重构 |
| -  Playwright E2E测试 |
| 3 周 |
| **文档与质量组** | QA + Docs |
| -  更新 README.md + CHANGELOG.md |
| -  编写《性能测试报告》|
| -  编写《UI 设计规范手册》|
| -  制定《发布 checklist》 |
| 2 周 |

### 8.2 里程碑节点

```
Week 1 (基础建设):
✅ ESLint/Prettier规则上线
✅ TypeScript 配置文件完成
✅ k6 + Playwright脚手架搭建

Week 2 (核心迁移):
⏳ Backend API层TS化 (路由层+服务层)
⏳ Frontend 核心页面 TS 迁移 (Dashboard/Assets/Users)
⏳ Design Tokens CSS变量注入

Week 3 (收尾优化):
🚧 E2E测试用例编写完成
🚧 性能压测报告输出
🚧 UI 响应式兼容性验证
🚧 文档完善 + Tag v1.3.0

Week 4 (发布窗口):
🎯 正式 release v1.3.0 Industrial Edition
```

---

## 9. 验收标准

### 9.1 硬性指标

**工程化:**
- [ ] `npm run lint` 返回 0 errors, ≤ 5 warnings
- [ ] `npm run format:check` 全量通过
- [ ] `npm run type-check` 零类型错误

**性能:**
- [ ] 500 并发场景下 P95 < 500ms
- [ ] QPS > 500 (正常读写操作)
- [ ] 内存占用稳定 < 500MB

**测试:**
- [ ] 单元测试覆盖率 ≥ 80%
- [ ] E2E 关键流程 100% Pass (登录/CRUD/审批链)
- [ ] 视觉回归测试无差异

**UI/UX:**
- [ ] PC/Tablet/Mobile三端均正常渲染
- [ ] 键盘导航无障碍 (Tab 键顺序合理)
- [ ] 文本对比度 WCAG AA 标准通过率 100%

**代码质量:**
- [ ] 无 JavaScript 残留 (全 TypeScript)
- [ ] Commit message符合 Conventional Commits
- [ ] Git 提交历史清晰无大改动堆砌

---

## 附录 A: 工具链选型总结

| 类别 | 工具 | 理由 |
|------|------|------|
| 语言 | TypeScript 5.x | 类型安全、IDE 友好、社区成熟 |
| Lint | ESLint 8.x + @typescript-eslint | Vue/TS双重支持 |
| Format | Prettier 3.x | 统一格式、配置简单 |
| 类型检查 | vue-tsc / tsc | 官方推荐 |
| 压测 | k6 0.45+ | JS 编写、Grafana 集成 |
| E2E | Playwright 1.40+ | VS Code 扩展强大 |
| 文档 | Storybook 7.x | 组件驱动开发必备 |
| 样式 | SCSS + CSS Variables | 预处理器 + Token 系统 |

---

*本文档持续更新，最后修订：2026-10-22*
