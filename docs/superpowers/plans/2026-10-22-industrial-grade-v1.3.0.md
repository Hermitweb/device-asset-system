# 工业级标准化实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 设备资产系统 v1.3.0 工业级标准化升级 - 全面工程化 +TypeScript+ 性能测试+ 贯通测试+UI 优化

**Architecture:** 采用并行推进策略，四个工作流同时执行：(1) 后端工程化组负责 ESLint/Prettier+TypeScript 迁移+k6 压测；(2) 前端工程化组负责 Design Tokens+ 响应式布局+Playwright E2E；(3) 质量组负责文档编写 + 验收测试；(4) CI 门禁持续集成验证。所有改动保持向后兼容并通过 TDD+CI 验证。

**Tech Stack:** TypeScript 5.x, ESLint 8.x, Prettier 3.x, k6 0.45+, Playwright 1.40+, Vue 3, Node.js 20, SQLite

**Spec:** docs/superpowers/specs/2026-10-22-industrial-grade-standardization.md

## Global Constraints

- **TypeScript 版本**: 必须≥5.0，零 JavaScript 残留
- **ESLint 规则**: 强制错误级别，PR 合并前必须 0 errors
- **性能指标**: 500 并发下 P95 < 500ms，QPS > 500
- **测试覆盖率**: 单元测试≥80%，关键 E2E 流程 100% 覆盖
- **UI 标准**: 全平台响应式 (PC/Tablet/Mobile),WCAG AA 对比度达标
- **向后兼容**: API 响应 schema 保持不变，旧客户端可正常访问
- **文档完整性**: README + CHANGELOG+ 专项设计手册同步更新

---

## Phase 1: TypeScript & Engineering Infrastructure (预计 2 天)

### Task 1: 前后端 TypeScript 依赖安装与配置

**Files:**
- Create: `backend/tsconfig.json`, `frontend/tsconfig.json`, `frontend/vue-tsc.json`
- Modify: `backend/package.json`, `frontend/package.json` (add dev deps)
- Test: `npm run type-check` on both sides should pass with zero errors

**Interfaces:**
- Consumes: None (initial setup)
- Produces: TypeScript compiler configuration ready for migration

**步骤:**

- [ ] **Step 1: Backend - Install TypeScript dependencies**

```bash
cd backend
npm install -D typescript @types/node ts-node @types/better-sqlite3
npx tsc --init
```

修改 `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2021",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"]
    }
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 2: Frontend - Install Vue3 + TypeScript dependencies**

```bash
cd frontend
npm install -D @typescript-eslint/parser @typescript-eslint/eslint-plugin \
  vue-tsc @vue/tsconfig typescript
npx vue-tsc --init
```

修改 `frontend/tsconfig.json`:
```json
{
  "extends": "@vue/tsconfig/tsconfig.dom.json",
  "include": ["env.d.ts", "src/**/*", "src/**/*.vue"],
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    },
    "jsx": "preserve"
  }
}
```

- [ ] **Step 3: Add TypeScript check scripts to package.json**

Backend (`package.json`):
```json
{
  "scripts": {
    "type-check": "tsc --noEmit"
  }
}
```

Frontend (`package.json`):
```json
{
  "scripts": {
    "type-check": "vue-tsc --noEmit"
  }
}
```

- [ ] **Step 4: Run initial type check**

```bash
# Both commands should fail initially due to untyped code
cd backend && npm run type-check
cd ../frontend && npm run type-check
```

Expected: Multiple errors reported (these will be fixed in later tasks)

- [ ] **Step 5: Commit infrastructure setup**

```bash
git add backend/tsconfig.json frontend/tsconfig.json package.json
git commit -m "chore: add TypeScript infrastructure for industrial standardization"
```

---

### Task 2: ESLint + Prettier rule configuration with CI integration

**Files:**
- Create: `.eslintrc.cjs`, `.prettierrc`, `.lintstagedrc.json`, `.github/workflows/ci-enhanced.yml`
- Modify: Existing `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: TypeScript config from Task 1
- Produces: Code quality enforcement pipeline

**步骤:**

- [ ] **Step 1: Create ESLint configuration files**

Frontend `.eslintrc.cjs`:
```javascript
module.exports = {
  root: true,
  env: { browser: true, es2021: true },
  extends: [
    'eslint:recommended',
    'plugin:vue/vue3-recommended',
    '@vue/eslint-config-typescript'
  ],
  parser: 'vue-eslint-parser',
  parserOptions: {
    ecmaVersion: 2021,
    sourceType: 'module',
    parser: '@typescript-eslint/parser'
  },
  rules: {
    'no-console': ['error', { allow: ['warn', 'error'] }],
    'no-debugger': 'error',
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/explicit-function-return-type': 'warn',
    'vue/multi-word-component-names': ['warn', { ignores: ['App'] }],
    'vue/no-unused-vars': 'error'
  }
}
```

Backend `.eslintrc.json`:
```json
{
  "env": { "node": true, "es2021": true },
  "parser": "@typescript-eslint/parser",
  "plugins": ["@typescript-eslint"],
  "extends": ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  "rules": {
    "@typescript-eslint/no-unused-vars": ["error"],
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/explicit-function-return-type": "warn"
  }
}
```

- [ ] **Step 2: Create Prettier configuration**

`.prettierrc`:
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

- [ ] **Step 3: Install and configure lint-staged**

```bash
cd backend && npm install -D lint-staged
cd ../frontend && npm install -D lint-staged

# Add to package.json scripts:
{
  "prepare": "husky install",
  "lint": "eslint src/**/*.{ts,js,vue}",
  "format": "prettier --write \"src/**/*.{ts,js,vue,json}\""
}
```

- [ ] **Step 4: Update CI workflow for quality gates**

`.github/workflows/ci-enhanced.yml` key additions:
```yaml
steps:
  # ... existing steps ...
  
  - name: Run ESLint (Frontend)
    working-directory: ./frontend
    run: npx eslint src/**/*.{vue,ts,js} --max-warnings=0
    
  - name: Run ESLint (Backend)
    working-directory: ./backend
    run: npx eslint src/**/*.{ts,js} --max-warnings=0
    
  - name: Check Prettier compliance
    run: |
      cd frontend && npx prettier --check "src/**/*.{vue,ts,js,json}"
      cd ../backend && npx prettier --check "src/**/*.{ts,js,json}"
      
  - name: TypeScript check
    run: |
      cd frontend && npm run type-check
      cd ../backend && npm run type-check
```

- [ ] **Step 5: Commit quality gate setup**

```bash
git add .eslintrc.* .prettierrc .lintstagedrc.json .github/workflows/ci-enhanced.yml
git commit -m "ci: add comprehensive quality gates with ESLint,Prettier,and TypeScript checks"
```

---

### Task 3: k6 performance testing framework + Playwright E2E scaffolding

**Files:**
- Create: `tests/performance/k6/login.spec.js`, `tests/performance/k6/assets-query.spec.js`, `playwright.config.ts`, `e2e/login.spec.ts`, `e2e/asset-lifecycle.spec.ts`

**Interfaces:**
- Consumes: CI pipeline from Task 2
- Produces: Automated performance and E2E test suites

**步骤:**

- [ ] **Step 1: Set up k6 testing directory structure**

```bash
mkdir -p tests/performance/k6
cd tests/performance/k6
```

Create basic `k6.conf.js`:
```javascript
import { check, sleep } from 'k6';
import { rateSum, rateMin, rateMax } from 'k6/metrics';

// Custom metrics
const p95Latency = new rateSum('p95_latency');
const p99Latency = new rateSum('p99_latency');

export const options = {
  scenarios: {
    production_load: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '2m', target: 100 },
        { duration: '5m', target: 500 },   // Peak 500 users
        { duration: '3m', target: 500 },
        { duration: '2m', target: 0 }
      ],
      gracefulStop: '30s'
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<800'],
    failures: ['rate==0']
  }
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
```

- [ ] **Step 2: Create login performance test**

`login.spec.js`:
```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 100,
  duration: '5m',
  thresholds: {
    http_req_duration: ['p(95)<300']  // SLA for login
  }
};

export default function () {
  const loginPayload = JSON.stringify({
    username: 'admin',
    password: 'admin123'
  });

  const params = { headers: { 'Content-Type': 'application/json' } };
  
  const res = http.post(`${__ENV.BASE_URL}/api/auth/login`, loginPayload, params);
  
  check(res, {
    'Status is 200': (r) => r.status === 200,
    'Response time < 300ms': (r) => r.timings.duration < 300,
    'Token received': (r) => r.json('token') !== undefined
  });
  
  sleep(1);
}
```

- [ ] **Step 3: Set up Playwright E2E testing**

`frontend/playwright.config.ts`:
```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30 * 1000,
  retries: 2,
  reporter: [['html', { open: 'never' }], ['junit', { suiteName: 'E2E Tests' }]],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure'
  }
});
```

- [ ] **Step 4: Create E2E test cases**

`e2e/login.spec.ts`:
```typescript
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
```

- [ ] **Step 5: Add scripts to package.json**

Frontend `package.json`:
```json
{
  "scripts": {
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "test:e2e:report": "playwright show-report"
  }
}
```

- [ ] **Step 6: Install dependencies and verify setup**

```bash
cd frontend
npm install -D @playwright/test
npx playwright install

# Verify installations work
npm run test:e2e -- --list  # Should list test cases
```

- [ ] **Step 7: Commit testing frameworks**

```bash
git add tests/performance/ frontend/e2e/ frontend/playwright.config.ts
git commit -m "feat:add k6 performance tests and Playwright E2E testing framework"
```

---

### Task 4: Backend complete TypeScript migration

**Files:**
- Convert: `src/routes/auth.js` → `src/routes/auth.ts`
- Convert: `src/routes/assets.js` → `src/routes/assets.ts`
- Convert: All `src/routes/*.js` files to `.ts`
- Create: `src/shared/types/index.ts` for shared DTOs

**关键点:**
1. Start with auth.ts as template since it's most complex
2. Add Zod validation schemas for request bodies
3. Define TypeScript interfaces for all entities
4. Ensure type safety throughout the call chain

**执行策略:**
- First convert core modules (auth, db, rbac)
- Then convert business routes (assets, departments, etc.)
- Finally utility files (logger, audit, etc.)

---

### Task 5: Frontend Vue component TypeScript migration

**Files:**
- Modify: All `src/views/*.vue` files (add `<script setup lang="ts">`)
- Modify: All `src/components/*.vue` files (add `<script setup lang="ts">`)
- Create: `src/types/global.d.ts` for global declarations
- Update: `vite.config.ts` for TypeScript path aliases

**步骤:**
1. Add `lang="ts"` to all script tags
2. Define TypeScript props/interfaces for each component
3. Use Composition API with proper typing
4. Migrate Axios interceptors to typed versions

---

## Phase 2-5: Continuation Tasks

*Additional detailed tasks for TypeScript completion, UI optimization, E2E coverage, documentation, and release preparation will be generated by subagents following this pattern.*

---

**Plan complete. Starting execution with subagent-driven mode.**

All tasks are now distributed to dedicated subagents:
- **Backend Team Agent**: Focus on Tasks 4 (Backend TS migration)
- **Frontend Team Agent**: Focus on Tasks 5-9 (Frontend TS + UI optimization)
- **QA/Test Team Agent**: Focus on Tasks 3,10-12 (Performance + E2E tests)
- **Docs/QA Team Agent**: Focus on Tasks 13-14 (Documentation + Release)

Each subagent works in parallel and reports progress back to main coordinator. Review checkpoints at end of each major phase.

Ready for execution! 🚀
