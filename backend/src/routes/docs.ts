import express from 'express';
import { Router } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from '../db.js';
import { auth } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Swagger UI 自托管：同源静态资源满足 helmet CSP（script/style-src 'self'），
// 不再依赖 jsdelivr CDN（此前被 CSP 全部拦截，页面无法渲染）
const SWAGGER_DIST_DIR = path.join(__dirname, '../../node_modules/swagger-ui-dist');
const LOCAL_PUBLIC_DIR = path.join(__dirname, '../../public');

const router = Router();

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: '设备资产管理系统 API',
    version: '1.0.0',
    description: '设备资产管理系统 REST API 文档'
  },
  servers: [{ url: '/api', description: 'API Server' }],
  components: {
    securitySchemes: {
      BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
    },
    schemas: {
      Asset: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          asset_code: { type: 'string' },
          card_code: { type: 'string' },
          name: { type: 'string' },
          category_id: { type: 'integer' },
          department_id: { type: 'integer' },
          location_id: { type: 'integer' },
          status: { type: 'string', enum: ['in_stock', 'in_use', 'maintenance', 'scrapped'] },
          purchase_date: { type: 'string', format: 'date' },
          original_value: { type: 'number' },
          net_value: { type: 'number' }
        }
      }
    }
  },
  paths: {
    '/auth/login': {
      post: {
        summary: '用户登录',
        tags: ['认证'],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', properties: { username: { type: 'string' }, password: { type: 'string' } } } } }
        },
        responses: {
          '200': {
            description: '登录成功',
            content: { 'application/json': { schema: { type: 'object', properties: { token: { type: 'string' }, user: { type: 'object' } } } } }
          }
        }
      }
    },
    '/auth/me': {
      get: {
        summary: '获取当前用户信息',
        tags: ['认证'],
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: '当前用户信息' } }
      }
    },
    '/assets': {
      get: {
        summary: '获取资产列表',
        tags: ['资产管理'],
        security: [{ BearerAuth: [] }],
        parameters: [
          { name: 'keyword', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20 } }
        ],
        responses: { '200': { description: '资产列表' } }
      },
      post: {
        summary: '新增资产',
        tags: ['资产管理'],
        security: [{ BearerAuth: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/Asset' } } } },
        responses: { '200': { description: '新增成功' } }
      }
    },
    '/assets/{id}': {
      get: { summary: '获取资产详情', tags: ['资产管理'], security: [{ BearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: '详情' } } },
      put: { summary: '更新资产', tags: ['资产管理'], security: [{ BearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: '更新成功' } } },
      delete: { summary: '删除资产', tags: ['资产管理'], security: [{ BearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: '删除成功' } } }
    },
    '/master/users': {
      get: { summary: '获取用户列表', tags: ['用户管理'], security: [{ BearerAuth: [] }], responses: { '200': { description: '用户列表' } } },
      post: { summary: '新增用户', tags: ['用户管理'], security: [{ BearerAuth: [] }], responses: { '200': { description: '新增成功' } } }
    },
    '/permissions/roles': {
      get: { summary: '获取角色权限配置', tags: ['权限管理'], security: [{ BearerAuth: [] }], responses: { '200': { description: '角色列表' } } }
    },
    '/permissions/user-permissions': {
      get: { summary: '获取当前用户权限', tags: ['权限管理'], security: [{ BearerAuth: [] }], responses: { '200': { description: '权限列表' } } }
    },
    '/permissions/definitions': {
      get: { summary: '获取权限定义', tags: ['权限管理'], security: [{ BearerAuth: [] }], responses: { '200': { description: '权限定义' } } }
    },
    '/reports/summary': {
      get: { summary: '获取报表汇总', tags: ['报表中心'], security: [{ BearerAuth: [] }], responses: { '200': { description: '报表数据' } } }
    },
    '/business/inventory': {
      get: { summary: '获取盘点任务列表', tags: ['盘点管理'], security: [{ BearerAuth: [] }], responses: { '200': { description: '任务列表' } } },
      post: { summary: '创建盘点任务', tags: ['盘点管理'], security: [{ BearerAuth: [] }], responses: { '200': { description: '创建成功' } } }
    },
    '/monitoring/system': {
      get: { summary: '获取系统监控数据', tags: ['系统监控'], security: [{ BearerAuth: [] }], responses: { '200': { description: '监控数据' } } }
    },
    '/messages/list': {
      get: { summary: '获取消息列表', tags: ['消息中心'], security: [{ BearerAuth: [] }], responses: { '200': { description: '消息列表' } } }
    },
    '/settings/config': {
      get: { summary: '获取系统配置', tags: ['系统设置'], responses: { '200': { description: '配置信息' } } }
    }
  },
  tags: [
    { name: '认证', description: '用户登录与认证' },
    { name: '资产管理', description: '资产CRUD操作' },
    { name: '用户管理', description: '用户管理接口' },
    { name: '权限管理', description: '角色与权限配置' },
    { name: '报表中心', description: '统计报表接口' },
    { name: '盘点管理', description: '盘点任务管理' },
    { name: '系统监控', description: '系统监控信息' },
    { name: '消息中心', description: '通知消息管理' },
    { name: '系统设置', description: '系统配置管理' }
  ]
};

router.get('/openapi.json', auth, (req, res) => {
  res.json(openApiSpec);
});

// 静态资源挂载在 auth 之后，与文档页面同等保护；public 目录在前以支持覆盖
router.use('/swagger-ui', auth, express.static(LOCAL_PUBLIC_DIR));
router.use('/swagger-ui', auth, express.static(SWAGGER_DIST_DIR));

router.get('/swagger', auth, (req, res) => {
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>API 文档 - 设备资产管理系统</title>
  <link rel="icon" type="image/png" href="/api/docs/swagger-ui/favicon-32x32.png" />
  <link rel="stylesheet" href="/api/docs/swagger-ui/swagger-ui.css" />
  <style>
    html { box-sizing: border-box; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; background: #fafafa; }
    .swagger-ui .topbar { display: none; }
    .container { margin-top: 20px; }
    .info .title { font-size: 24px; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/api/docs/swagger-ui/swagger-ui-bundle.js"></script>
  <script src="/api/docs/swagger-ui/swagger-ui-standalone-preset.js"></script>
  <script src="/api/docs/swagger-ui/swagger-init.js"></script>
</body>
</html>`;
  res.send(html);
});

router.get('/', auth, (req, res) => {
  res.redirect('/api/docs/swagger');
});

export default router;
