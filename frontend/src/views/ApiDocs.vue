<template>
  <div>
    <div class="page-header">
      <span class="page-title">API 文档</span>
      <el-button type="primary" link @click="openInNewTab">
        <el-icon><TopRight /></el-icon> 在新窗口打开
      </el-button>
    </div>

    <div class="card">
      <el-alert
        type="info"
        show-icon
        :closable="false"
        style="margin-bottom: 15px"
      >
        <template #title>
          Swagger UI 提供完整的 API 接口文档和在线调试功能。使用系统登录后的 Token 可直接在文档页面进行接口测试。
        </template>
      </el-alert>

      <el-row :gutter="20">
        <el-col :xs="24" :sm="12" :lg="8">
          <el-card shadow="hover" class="quick-card" @click="openInNewTab">
            <div class="quick-icon" style="background: #5b6fc4"><el-icon :size="32"><Document /></el-icon></div>
            <div class="quick-title">Swagger UI</div>
            <div class="quick-desc">完整的 API 接口文档与在线调试</div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="12" :lg="8">
          <el-card shadow="hover" class="quick-card" @click="fetchSpec">
            <div class="quick-icon" style="background: #4a9d8f"><el-icon :size="32"><Setting /></el-icon></div>
            <div class="quick-title">OpenAPI Spec</div>
            <div class="quick-desc">查看原始 OpenAPI 3.0 规范</div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="12" :lg="8">
          <el-card shadow="hover" class="quick-card" @click="copyCurl">
            <div class="quick-icon" style="background: #b07d4a"><el-icon :size="32"><CopyDocument /></el-icon></div>
            <div class="quick-title">cURL 示例</div>
            <div class="quick-desc">复制常用接口的 cURL 示例命令</div>
          </el-card>
        </el-col>
      </el-row>

      <el-divider content-position="left">接口列表</el-divider>

      <el-table :data="endpointList" stripe border>
        <el-table-column type="index" width="60" />
        <el-table-column prop="method" label="方法" width="100">
          <template #default="{ row }">
            <el-tag :type="methodColor(row.method)">{{ row.method }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="path" label="路径" min-width="200" />
        <el-table-column prop="summary" label="描述" min-width="200" />
        <el-table-column prop="tag" label="分组" width="120">
          <template #default="{ row }">
            <el-tag size="small">{{ row.tag }}</el-tag>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { Document, Setting, CopyDocument, TopRight } from '@element-plus/icons-vue';
import api from '../api';

const endpointList = ref([]);

const methodColor = (method) => {
  const map = { GET: 'success', POST: 'warning', PUT: 'primary', DELETE: 'danger', PATCH: 'info' };
  return map[method] || 'info';
};

const loadSpec = async () => {
  try {
    const spec = await api.get('/docs/openapi.json');
    const list = [];
    for (const [path, methods] of Object.entries(spec.paths || {})) {
      for (const [method, details] of Object.entries(methods)) {
        if (['get', 'post', 'put', 'delete', 'patch'].includes(method)) {
          list.push({
            method: method.toUpperCase(),
            path,
            summary: details.summary || '',
            tag: (details.tags && details.tags[0]) || ''
          });
        }
      }
    }
    endpointList.value = list;
  } catch (e) {
    console.error(e);
  }
};

const openInNewTab = () => {
  const win = window.open('/api/docs/swagger', '_blank');
  if (!win) ElMessage.warning('浏览器阻止了弹窗，请允许弹窗后重试');
};

const fetchSpec = async () => {
  try {
    const spec = await api.get('/docs/openapi.json');
    const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'openapi.json';
    a.click();
    URL.revokeObjectURL(url);
    ElMessage.success('OpenAPI 规范已下载');
  } catch {}
};

const copyCurl = async () => {
  // 文档示例：浏览器端改用 HttpOnly Cookie，非浏览器客户端使用 Bearer 令牌
  const token = '<your_token>';
  const sample = `# 登录
curl -X POST http://localhost:3000/api/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"username":"admin","password":"admin123"}'

# 获取资产列表
curl http://localhost:3000/api/assets \\
  -H "Authorization: Bearer ${token}"

# 创建资产
curl -X POST http://localhost:3000/api/assets \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -d '{"asset_code":"ZC001","name":"测试资产","status":"in_stock"}'

# 获取用户权限
curl http://localhost:3000/api/permissions/user-permissions \\
  -H "Authorization: Bearer ${token}"`;
  try {
    await navigator.clipboard.writeText(sample);
    ElMessage.success('cURL 示例已复制到剪贴板');
  } catch {
    ElMessage.warning('复制失败，请手动复制');
  }
};

onMounted(loadSpec);
</script>

<style scoped>
.quick-card { cursor: pointer; transition: all .2s; text-align: center; }
.quick-card:hover { transform: translateY(-4px); box-shadow: 0 4px 16px rgba(0,0,0,.1); }
.quick-icon { display: inline-flex; align-items: center; justify-content: center; width: 60px; height: 60px; border-radius: 12px; color: var(--color-white); margin-bottom:var(--spacing-1_25); }
.quick-title { font-weight: bold; font-size: var(--font-size-lg); margin-bottom:5px; }
.quick-desc { color: var(--text-secondary); font-size: var(--font-size-sm); }
</style>















