<template>
  <div class="monitoring-container">
    <el-row :gutter="20">
      <el-col :span="8">
        <el-card shadow="hover">
          <template #header>
            <span>系统资源</span>
          </template>
          <div v-loading="loading" class="resource-info">
            <div class="info-item">
              <span class="label">CPU 负载:</span>
              <span class="value">{{ system.cpu?.load_1min || '--' }}%</span>
            </div>
            <div class="info-item">
              <span class="label">内存使用:</span>
              <span class="value">{{ system.memory?.usage_percent || '--' }}%</span>
            </div>
            <div class="info-item">
              <span class="label">系统运行:</span>
              <span class="value">{{ system.uptime?.system || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">进程运行:</span>
              <span class="value">{{ system.uptime?.process || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">主机名:</span>
              <span class="value">{{ system.hostname || '--' }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="8">
        <el-card shadow="hover">
          <template #header>
            <span>数据库信息</span>
          </template>
          <div v-loading="loading" class="resource-info">
            <div class="info-item">
              <span class="label">数据库类型:</span>
              <span class="value">{{ system.database?.type || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">数据库大小:</span>
              <span class="value">{{ system.database?.size || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">数据库路径:</span>
              <span class="value path">{{ system.database?.path || '--' }}</span>
            </div>
          </div>
          <el-divider />
          <div class="db-stats">
            <div v-for="table in dbStats.tables" :key="table.table" class="db-stat-item">
              <span class="table-name">{{ getTableName(table.table) }}</span>
              <el-progress :percentage="Math.min(table.count / 10, 100)" :stroke-width="8" />
              <span class="table-count">{{ table.count }} 条</span>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <el-col :span="8">
        <el-card shadow="hover">
          <template #header>
            <span>系统配置</span>
          </template>
          <div v-loading="configLoading" class="resource-info">
            <div class="info-item">
              <span class="label">Node版本:</span>
              <span class="value">{{ config.node_version || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">运行环境:</span>
              <span class="value">
                <el-tag :type="config.environment === 'production' ? 'success' : 'warning'" size="small">
                  {{ config.environment || '--' }}
                </el-tag>
              </span>
            </div>
            <div class="info-item">
              <span class="label">端口:</span>
              <span class="value">{{ config.port || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">API限流:</span>
              <span class="value">{{ config.api_rate_limit || '--' }} 次/分钟</span>
            </div>
            <div class="info-item">
              <span class="label">加密强度:</span>
              <span class="value">{{ config.bcrypt_rounds || '--' }} 轮</span>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
    
    <el-row :gutter="20" style="margin-top: 20px">
      <el-col :span="24">
        <el-card shadow="hover">
          <template #header>
            <div class="card-header">
              <span>系统日志</span>
              <div>
                <el-select v-model="logType" size="small" style="width: 120px; margin-right: 8px">
                  <el-option label="错误日志" value="error" />
                  <el-option label="警告日志" value="warn" />
                  <el-option label="信息日志" value="info" />
                </el-select>
                <el-switch v-model="hideNoise" active-text="过滤404" size="small" style="margin-right: 8px" />
                <el-button size="small" @click="clearOldLogs" type="danger">清空日志</el-button>
                <el-button size="small" @click="fetchData">刷新</el-button>
              </div>
            </div>
          </template>
          <div v-loading="logsLoading">
            <el-table :data="logs" stripe>
              <el-table-column prop="date" label="日期" width="120" />
              <el-table-column label="行数" width="100">
                <template #default="{ row }">
                  {{ row.lines }}{{ row.filteredCount > 0 ? ` (已过滤${row.filteredCount})` : '' }}
                </template>
              </el-table-column>
              <el-table-column prop="size" label="大小" width="100" />
              <el-table-column label="日志预览" min-width="400">
                <template #default="{ row }">
                  <pre class="log-preview">{{ row.preview || '（无有效日志）' }}</pre>
                </template>
              </el-table-column>
            </el-table>
            <el-empty v-if="logs.length === 0 && !logsLoading" :description="`暂无${logType === 'error' ? '错误' : logType === 'warn' ? '警告' : '信息'}日志`" />
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue';
import axios from 'axios';

const loading = ref(false);
const configLoading = ref(false);
const logsLoading = ref(false);

const system = ref({});
const dbStats = ref({ tables: [] });
const config = ref({});
const logs = ref([]);

const logType = ref('error');
const hideNoise = ref(true);

let timer = null;

const tableNameMap = {
  users: '用户',
  assets: '资产',
  categories: '类别',
  departments: '部门',
  suppliers: '供应商',
  locations: '存放地点',
  asset_transfers: '调拨记录',
  asset_repairs: '维修记录',
  asset_scraps: '报废记录',
  inventory_tasks: '盘点任务',
  operation_logs: '操作日志'
};

const getTableName = (name) => tableNameMap[name] || name;

const fetchSystem = async () => {
  try {
    const token = localStorage.getItem('token');
    const noiseParam = hideNoise.value ? '1' : '0';
    const [sysRes, dbRes, configRes, logsRes] = await Promise.all([
      axios.get('/api/monitoring/system', { headers: { Authorization: `Bearer ${token}` } }),
      axios.get('/api/monitoring/database-stats', { headers: { Authorization: `Bearer ${token}` } }),
      axios.get('/api/monitoring/config', { headers: { Authorization: `Bearer ${token}` } }),
      axios.get(`/api/monitoring/logs?type=${logType.value}&hideNoise=${noiseParam}`, { headers: { Authorization: `Bearer ${token}` } })
    ]);
    
    system.value = sysRes.data;
    dbStats.value = dbRes.data;
    config.value = configRes.data;
    logs.value = logsRes.data.logs || [];
  } catch (e) {
    console.error('Fetch monitoring error:', e.message);
  }
};

const clearOldLogs = async () => {
  if (!confirm('确定要清空所有历史日志文件吗？此操作不可恢复！')) return;
  try {
    const token = localStorage.getItem('token');
    await axios.post('/api/monitoring/clear-logs', {}, {
      headers: { Authorization: `Bearer ${token}` }
    });
    alert('日志已清空');
    fetchSystem();
  } catch (e) {
    alert('清空失败: ' + (e?.response?.data?.error || e.message));
  }
};

const fetchData = fetchSystem;

onMounted(() => {
  fetchSystem();
  timer = setInterval(fetchSystem, 30 * 1000);
});

watch([logType, hideNoise], () => {
  fetchSystem();
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.monitoring-container {
  padding: 20px;
}

.resource-info .info-item {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 14px;
}

.resource-info .label {
  color: #909399;
}

.resource-info .value {
  color: #303133;
  font-weight: 500;
}

.resource-info .value.path {
  font-size: 12px;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.db-stats .db-stat-item {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
  font-size: 13px;
}

.db-stats .table-name {
  width: 80px;
  color: #606266;
}

.db-stats .table-count {
  width: 60px;
  text-align: right;
  color: #909399;
  font-size: 12px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.log-preview {
  background: #f5f7fa;
  padding: 8px 12px;
  border-radius: 4px;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.6;
  max-height: 200px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  margin: 0;
}
</style>
