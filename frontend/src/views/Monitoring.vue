<template>
  <div class="monitoring-container">
    <el-row :gutter="20" class="monitor-info-row">
      <el-col :xs="24" :sm="12" :lg="8">
        <el-card shadow="hover" class="monitor-info-card">
          <template #header>
            <div class="card-header">
              <span>系统资源</span>
              <el-button v-if="isAdmin" size="small" link type="primary" @click="saveMonitorFields">保存</el-button>
            </div>
          </template>
          <div v-loading="loading" class="resource-info">
            <div class="info-item">
              <span class="label">CPU 负载:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.cpu.load_1min']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ system.cpu?.load_1min || '--' }}%</span>
            </div>
            <div class="info-item">
              <span class="label">内存使用:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.memory.usage_percent']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ system.memory?.usage_percent || '--' }}%</span>
            </div>
            <div class="info-item">
              <span class="label">系统运行:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.uptime.system']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ system.uptime?.system || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">进程运行:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.uptime.process']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ system.uptime?.process || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">主机名:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.hostname']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ system.hostname || '--' }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
      
      <el-col :xs="24" :sm="12" :lg="8">
        <el-card shadow="hover" class="monitor-info-card">
          <template #header>
            <div class="card-header">
              <span>数据库信息</span>
              <el-button v-if="isAdmin" size="small" link type="primary" @click="saveMonitorFields">保存</el-button>
            </div>
          </template>
          <div v-loading="loading" class="resource-info">
            <div class="info-item">
              <span class="label">数据库类型:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.database.type']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ system.database?.type || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">数据库大小:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.database.size']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ system.database?.size || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">数据库路径:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoring.database.path']" size="small" class="mon-value-input" />
              <el-tooltip v-else :content="system.database?.path || '--'" placement="top" :disabled="!system.database?.path">
                <span class="value path">{{ system.database?.path || '--' }}</span>
              </el-tooltip>
            </div>
          </div>
        </el-card>
      </el-col>

      <el-col :xs="24" :sm="12" :lg="8">
        <el-card shadow="hover" class="monitor-info-card">
          <template #header>
            <div class="card-header">
              <span>系统配置</span>
              <div>
                <el-button v-if="isAdmin" size="small" link type="primary" @click="saveMonitorFields">保存</el-button>
                <el-button v-if="isAdmin" size="small" link type="primary" @click="goEditConfig">编辑配置</el-button>
              </div>
            </div>
          </template>
          <div v-loading="configLoading" class="resource-info">
            <div class="info-item">
              <span class="label">Node版本:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoringConfig.node_version']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ config.node_version || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">运行环境:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoringConfig.environment']" size="small" class="mon-value-input" />
              <el-tag v-else :type="config.environment === 'production' ? 'success' : 'warning'" size="small">{{ config.environment || '--' }}</el-tag>
            </div>
            <div class="info-item">
              <span class="label">端口:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoringConfig.port']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ config.port || '--' }}</span>
            </div>
            <div class="info-item">
              <span class="label">API限流:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoringConfig.api_rate_limit']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ config.api_rate_limit || '--' }} 次/分钟</span>
            </div>
            <div class="info-item">
              <span class="label">加密强度:</span>
              <el-input v-if="isAdmin" v-model="monitorForm['monitoringConfig.bcrypt_rounds']" size="small" class="mon-value-input" />
              <span v-else class="value">{{ config.bcrypt_rounds || '--' }} 轮</span>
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
              <span>数据库表统计</span>
            </div>
          </template>
          <div v-loading="loading" class="db-stats">
            <div v-for="table in dbStats.tables" :key="table.table" class="db-stat-item">
              <span class="table-name">{{ getTableName(table.table) }}</span>
              <el-progress :percentage="Math.min(table.count / 10, 100)" :stroke-width="8" />
              <span class="table-count">{{ table.count }} 条</span>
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

<script setup lang="ts">
import { ref, watch, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { reactive } from 'vue';
import api from '../api';
import { useAuthStore } from '../stores/auth';

const router = useRouter();
const authStore = useAuthStore();
const isAdmin = computed(() => authStore.isAdmin);
const goEditConfig = () => router.push({ path: '/settings', query: { tab: 'runtime' } });

// 就地可编辑字段
const monitorForm = reactive<Record<string, string>>({});
const monitorPaths = [
  'monitoring.cpu.load_1min', 'monitoring.memory.usage_percent', 'monitoring.uptime.system',
  'monitoring.uptime.process', 'monitoring.hostname', 'monitoring.database.type',
  'monitoring.database.size', 'monitoring.database.path', 'monitoringConfig.node_version',
  'monitoringConfig.environment', 'monitoringConfig.port', 'monitoringConfig.api_rate_limit',
  'monitoringConfig.bcrypt_rounds'
];
const fillMonitorForm = () => {
  const s: any = system.value || {};
  const c: any = config.value || {};
  const values: Record<string, any> = {
    'monitoring.cpu.load_1min': s.cpu?.load_1min,
    'monitoring.memory.usage_percent': s.memory?.usage_percent,
    'monitoring.uptime.system': s.uptime?.system,
    'monitoring.uptime.process': s.uptime?.process,
    'monitoring.hostname': s.hostname,
    'monitoring.database.type': s.database?.type,
    'monitoring.database.size': s.database?.size,
    'monitoring.database.path': s.database?.path,
    'monitoringConfig.node_version': c.node_version,
    'monitoringConfig.environment': c.environment,
    'monitoringConfig.port': c.port,
    'monitoringConfig.api_rate_limit': c.api_rate_limit,
    'monitoringConfig.bcrypt_rounds': c.bcrypt_rounds
  };
  for (const p of monitorPaths) monitorForm[p] = values[p] === undefined || values[p] === null ? '' : String(values[p]);
};
const saveMonitorFields = async () => {
  try {
    const overrides: Record<string, string> = {};
    for (const p of monitorPaths) overrides[p] = monitorForm[p] ?? '';
    const res = await api.put('/runtime-config/display-overrides', { overrides });
    ElMessage.success(res.message || '已保存');
    await fetchData();
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '保存失败');
  }
};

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
    // 使用 api 实例（withCredentials 自动携带 HttpOnly Cookie）
    const noiseParam = hideNoise.value ? '1' : '0';
    const [sysRes, dbRes, configRes, logsRes] = await Promise.all([
      api.get('/monitoring/system'),
      api.get('/monitoring/database-stats'),
      api.get('/monitoring/config'),
      api.get(`/monitoring/logs?type=${logType.value}&hideNoise=${noiseParam}`)
    ]);

    system.value = sysRes;
    dbStats.value = dbRes;
    config.value = configRes;
    logs.value = logsRes.logs || [];
    fillMonitorForm();
  } catch (e) {
    console.error('Fetch monitoring error:', e.message);
  }
};

const clearOldLogs = async () => {
  if (!confirm('确定要清空所有历史日志文件吗？此操作不可恢复！')) return;
  try {
    await api.post('/monitoring/clear-logs', {});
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
  padding:var(--spacing-md);
}

/* 三张信息卡等高：让 el-col 拉伸、卡片撑满，避免底边参差 */
.monitor-info-row {
  align-items: stretch;
}
.monitor-info-row .monitor-info-card {
  height: 100%;
}

.resource-info .info-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap:var(--spacing-sm);
  margin-bottom:var(--spacing-md);
  font-size: var(--font-size-base);
}

.resource-info .label {
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}

.resource-info .value {
  color: var(--text-primary);
  font-weight: var(--font-weight-medium);
  text-align: right;
  min-width: 0;
  font-variant-numeric: tabular-nums;
}

.resource-info .value.path {
  font-size: var(--font-size-xs);
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.db-stats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap:var(--spacing-sm) var(--spacing-lg);
}
.db-stats .db-stat-item {
  display: flex;
  align-items: center;
  gap:var(--spacing-sm);
  font-size: var(--font-size-sm);
}
.db-stats .db-stat-item :deep(.el-progress) {
  flex: 1;
}

.db-stats .table-name {
  width: 80px;
  color: var(--text-regular);
}

.db-stats .table-count {
  width: 60px;
  text-align: right;
  color: var(--text-secondary);
  font-size: var(--font-size-xs);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.mon-value-input {
  width: 130px;
}
.log-preview {
  background: var(--bg-color-base);
  padding:var(--spacing-lg);
  border-radius: 4px;
  font-family: Consolas, Monaco, monospace;
  font-size: var(--font-size-xs);
  line-height: 1.6;
  max-height: 200px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
  margin:0;
}
</style>















