<template>
  <div>
    <div class="page-header">
      <span class="page-title">盘点管理</span>
      <div>
        <el-button @click="openBatchScanDialog"><el-icon><Files /></el-icon> 批量扫码</el-button>
        <el-button type="primary" @click="openCreateDialog"><el-icon><Plus /></el-icon> 新建盘点任务</el-button>
      </div>
    </div>

    <el-row v-if="!currentTask" :gutter="16" class="status-stats-row">
      <el-col :xs="12" :sm="12">
        <div class="card stat-card status-stat">
          <div class="stat-value" style="color: var(--warning-color)">{{ activeTaskCount }}</div>
          <div class="stat-label">进行中</div>
        </div>
      </el-col>
      <el-col :xs="12" :sm="12">
        <div class="card stat-card status-stat">
          <div class="stat-value" style="color: var(--success-color)">{{ completedTaskCount }}</div>
          <div class="stat-label">已完成</div>
        </div>
      </el-col>
    </el-row>

    <div class="card" v-if="currentTask">
      <div class="page-header">
        <div>
          <span class="page-title">{{ currentTask.name }}</span>
          <el-tag style="margin-left:var(--spacing-1_25)">{{ taskStatusText(currentTask.status) }}</el-tag>
        </div>
        <div>
          <el-button @click="currentTask = null">返回</el-button>
          <el-button
            v-if="currentTask.status === 'completed'"
            type="warning"
            @click="exportDiffReport"
          >
            <el-icon><Download /></el-icon> 导出差异报告
          </el-button>
          <el-button
            v-if="currentTask.status === 'pending' && hasPerm('inventory:complete')"
            type="success"
            @click="completeTask"
          >
            完成盘点
          </el-button>
        </div>
      </div>

      <el-descriptions :column="4" border style="margin-bottom:15px" size="small">
        <el-descriptions-item label="资产总数">{{ taskItems.length }}</el-descriptions-item>
        <el-descriptions-item label="已盘点">{{ taskItems.filter(i => i.result !== 'pending').length }}</el-descriptions-item>
        <el-descriptions-item label="一致">{{ taskItems.filter(i => i.result === 'consistent').length }}</el-descriptions-item>
        <el-descriptions-item label="差异"><span style="color: #f56c6c; font-weight: bold">{{ taskItems.filter(i => i.result === 'diff').length }}</span></el-descriptions-item>
      </el-descriptions>

      <div class="search-bar">
        <el-input v-model="scanCode" placeholder="扫码或输入资产编码后回车" style="width: 280px" clearable @keyup.enter="autoMatch">
          <template #prefix><el-icon><Cellphone /></el-icon></template>
        </el-input>
        <el-button type="primary" @click="autoMatch">自动匹配</el-button>
        <el-button @click="openScanHistoryDialog">扫码历史</el-button>
        <el-select v-model="resultFilter" placeholder="筛选结果" style="width: 140px; margin-left:auto" clearable>
          <el-option label="待盘点" value="pending" />
          <el-option label="一致" value="consistent" />
          <el-option label="差异" value="diff" />
        </el-select>
      </div>

      <el-table :data="filteredItems" v-loading="itemsLoading" stripe border max-height="500" @row-click="onRowClick" highlight-current-row>
        <el-table-column type="index" width="50" />
        <el-table-column prop="asset_code" label="资产编码" width="130" />
        <el-table-column prop="asset_name" label="资产名称" show-overflow-tooltip min-width="150" />
        <el-table-column prop="location_name" label="存放地点" width="130" />
        <el-table-column prop="system_quantity" label="系统数量" width="100" />
        <el-table-column label="实际盘点" width="150">
          <template #default="{ row }">
            <el-input-number
              v-model="row.actual_quantity"
              :min="0"
              size="small"
              controls-position="right"
              @change="saveItem(row)"
            />
          </template>
        </el-table-column>
        <el-table-column prop="result" label="盘点结果" width="100">
          <template #default="{ row }">
            <el-tag :type="row.result === 'consistent' ? 'success' : row.result === 'diff' ? 'danger' : 'info'">
              {{ row.result === 'consistent' ? '一致' : row.result === 'diff' ? '差异' : '待盘点' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="operator" label="操作人" width="100" />
        <el-table-column prop="operated_at" label="盘点时间" width="160" />
      </el-table>
    </div>

    <div class="card" v-else>
      <el-table :data="tasks" v-loading="loading" stripe border>
        <el-table-column type="index" width="50" />
        <el-table-column prop="name" label="任务名称" min-width="180" />
        <el-table-column prop="scope" label="范围" width="100" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'completed' ? 'success' : 'warning'">{{ taskStatusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="creator" label="创建人" width="100" />
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openTask(row)">查看</el-button>
            <el-button size="small" type="warning" link @click="exportDiffReport(row)">导出报告</el-button>
          
            <el-button v-if="authStore.isAdmin" size="small" type="danger" link @click="handleDeleteDoc(row)">删除</el-button></template>
        </el-table-column>
        <template #empty>
          <EmptyState icon="box" title="暂无盘点任务" description="新建盘点任务后，可逐台扫码核对资产实存情况" actionText="新建盘点任务" @action="openCreateDialog" />
        </template>
      </el-table>
    </div>

    <el-dialog v-model="createDialog" title="新建盘点任务" width="var(--dialog-w-md)">
      <el-form :model="taskForm" label-width="100px">
        <el-form-item label="任务名称">
          <el-input v-model="taskForm.name" />
        </el-form-item>
        <el-form-item label="范围">
          <el-select v-model="taskForm.scope" style="width: 100%">
            <el-option label="全部资产" value="all" />
          </el-select>
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="taskForm.description" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createDialog = false">取消</el-button>
        <el-button type="primary" @click="createTask">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="batchScanDialog" title="批量扫码盘点" width="var(--dialog-w-md)">
      <div style="margin-bottom:15px">
        <el-alert type="info" :closable="false" show-icon>
          将多个资产编码粘贴到下方文本框（每行一个），系统将自动匹配并标记为"已盘点一致"。
        </el-alert>
      </div>
      <el-input
        v-model="batchScanText"
        type="textarea"
        :rows="8"
        placeholder="每行输入一个资产编码，例如：&#10;ZC001&#10;ZC002&#10;ZC003"
      />
      <div style="margin-top:var(--spacing-1_25); display: flex; gap:var(--spacing-1_25)">
        <el-upload
          :auto-upload="false"
          :show-file-list="false"
          accept=".txt,.csv"
          :on-change="handleBatchFile"
        >
          <el-button><el-icon><Upload /></el-icon> 从文件导入</el-button>
        </el-upload>
        <el-button @click="batchScanText = ''">清空</el-button>
      </div>
      <div v-if="batchScanResult" style="margin-top: var(--spacing-1_25)">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="总计">{{ batchScanResult.total }}</el-descriptions-item>
          <el-descriptions-item label="成功匹配" :span="1"><span style="color: #67c23a; font-weight: bold">{{ batchScanResult.success }}</span></el-descriptions-item>
          <el-descriptions-item label="未匹配" :span="1"><span style="color: #f56c6c; font-weight: bold">{{ batchScanResult.failed }}</span></el-descriptions-item>
        </el-descriptions>
        <div v-if="batchScanResult.failedList.length" style="margin-top:var(--spacing-1_5); color: #f56c6c; font-size: var(--font-size-xs)">
          未匹配的编码：{{ batchScanResult.failedList.join('、') }}
        </div>
      </div>
      <template #footer>
        <el-button @click="batchScanDialog = false">取消</el-button>
        <el-button type="primary" @click="executeBatchScan">执行扫码</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="scanHistoryDialog" title="扫码历史记录" width="var(--dialog-w-md)">
      <el-timeline v-if="scanHistory.length">
        <el-timeline-item
          v-for="(item, idx) in scanHistory"
          :key="idx"
          :timestamp="item.time"
          :color="item.success ? '#67c23a' : '#f56c6c'"
        >
          <div>
            <strong>{{ item.code }}</strong>
            <span style="margin-left:var(--spacing-1_25)" :style="{ color: item.success ? '#67c23a' : '#f56c6c' }">
              {{ item.success ? '盘点成功' : '未找到资产' }}
            </span>
          </div>
          <div v-if="item.success && item.name" style="font-size: var(--font-size-xs); color: #909399">{{ item.name }}</div>
        </el-timeline-item>
      </el-timeline>
      <EmptyState v-else icon="box" title="暂无扫码记录" description="扫描资产条码后，记录会显示在这里" />
      <template #footer>
        <el-button @click="scanHistory = []; localStorage.removeItem('scanHistory')">清空历史</el-button>
        <el-button type="primary" @click="scanHistoryDialog = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { downloadRowsAsExcel } from '../utils/excel';
import api from '../api';
import EmptyState from '../components/EmptyState.vue';
import { useAuthStore } from '../stores/auth';

const authStore = useAuthStore();
const hasPerm = (p) => authStore.hasPermission(p);

const tasks = ref([]);
const activeTaskCount = computed(() => tasks.value.filter(t => t.status !== 'completed').length);
const completedTaskCount = computed(() => tasks.value.filter(t => t.status === 'completed').length);
const loading = ref(false);
const currentTask = ref(null);
const taskItems = ref([]);
const itemsLoading = ref(false);
const createDialog = ref(false);
const scanCode = ref('');
const resultFilter = ref('');
const taskForm = reactive({ name: '', scope: 'all', description: '' });

const batchScanDialog = ref(false);
const batchScanText = ref('');
const batchScanResult = ref(null);

const scanHistoryDialog = ref(false);
const scanHistory = ref([]);

const filteredItems = computed(() => {
  if (!resultFilter.value) return taskItems.value;
  return taskItems.value.filter(i => i.result === resultFilter.value);
});

watch([currentTask], () => {
  resultFilter.value = '';
  batchScanResult.value = null;
  if (currentTask.value) {
    const history = localStorage.getItem('scanHistory');
    scanHistory.value = history ? JSON.parse(history) : [];
  }
}, { immediate: false });

const saveScanHistory = (code, success, name = '') => {
  const history = JSON.parse(localStorage.getItem('scanHistory') || '[]');
  history.unshift({ code, success, name, time: new Date().toLocaleString() });
  if (history.length > 100) history.pop();
  localStorage.setItem('scanHistory', JSON.stringify(history));
  scanHistory.value = history;
};

const loadTasks = async () => {
  loading.value = true;
  try { tasks.value = await api.get('/business/inventory'); } finally { loading.value = false; }
};

const openTask = async (row) => {
  currentTask.value = row;
  await loadItems();
};

const loadItems = async () => {
  itemsLoading.value = true;
  try { taskItems.value = await api.get(`/business/inventory/${currentTask.value.id}/items`); }
  finally { itemsLoading.value = false; }
};

const openCreateDialog = () => {
  Object.assign(taskForm, {
    name: `盘点任务-${new Date().toLocaleDateString()}`,
    scope: 'all',
    description: ''
  });
  createDialog.value = true;
};

const createTask = async () => {
  try {
    const res = await api.post('/business/inventory', taskForm);
    ElMessage.success('创建成功');
    createDialog.value = false;
    loadTasks();
  } catch {}
};

const saveItem = async (row) => {
  if (!hasPerm('inventory:execute')) {
    ElMessage.warning('当前角色没有"执行盘点"权限，无法保存盘点数量。可在权限管理页申请开启');
    return;
  }
  try {
    await api.put(`/business/inventory/items/${row.id}`, { actual_quantity: row.actual_quantity });
    row.result = row.actual_quantity === row.system_quantity ? 'consistent' : 'diff';
  } catch (e) {
    const msg = e?.response?.data?.message || e?.response?.data?.error || e?.message || '保存失败';
    ElMessage.error(`保存盘点数据失败：${msg}`);
  }
};

const autoMatch = async () => {
  if (!scanCode.value) return;
  const item = taskItems.value.find(i => i.asset_code === scanCode.value || i.card_code === scanCode.value);
  if (item) {
    item.actual_quantity = item.system_quantity;
    item.result = 'consistent';
    await saveItem(item);
    ElMessage.success(`盘点成功: ${item.asset_name}`);
    saveScanHistory(scanCode.value, true, item.asset_name);
    scanCode.value = '';
  } else {
    ElMessage.warning('未找到该资产');
    saveScanHistory(scanCode.value, false);
    scanCode.value = '';
  }
};

const openBatchScanDialog = () => {
  batchScanText.value = '';
  batchScanResult.value = null;
  if (!currentTask.value) {
    const pendingTask = tasks.value.find(t => t.status === 'pending');
    if (pendingTask) {
      ElMessageBox.confirm(`当前没有进行中的盘点任务，是否打开「${pendingTask.name}」？`, '打开历史任务', { type: 'info', confirmButtonText: '打开' })
        .then(() => openTask(pendingTask))
        .catch(() => {});
    } else {
      ElMessage.warning('请先创建或打开一个盘点任务');
      return;
    }
  }
  batchScanDialog.value = true;
};

const handleBatchFile = (file) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    const text = e.target.result;
    const codes = text.split(/[\r\n,;\t]+/).map(c => c.trim()).filter(Boolean);
    batchScanText.value = codes.join('\n');
    ElMessage.success(`已导入 ${codes.length} 个编码`);
  };
  reader.readAsText(file.raw);
};

const executeBatchScan = async () => {
  const codes = batchScanText.value.split(/[\r\n]+/).map(c => c.trim()).filter(Boolean);
  if (!codes.length) {
    ElMessage.warning('请先输入要盘点的资产编码，或从文件导入');
    return;
  }
  let success = 0;
  const failedList = [];
  for (const code of codes) {
    const item = taskItems.value.find(i => i.asset_code === code || i.card_code === code);
    if (item) {
      item.actual_quantity = item.system_quantity;
      item.result = 'consistent';
      await saveItem(item);
      saveScanHistory(code, true, item.asset_name);
      success++;
    } else {
      failedList.push(code);
      saveScanHistory(code, false);
    }
  }
  batchScanResult.value = { total: codes.length, success, failed: failedList.length, failedList };
  ElMessage.success(`盘点完成：成功 ${success} 条，失败 ${failedList.length} 条`);
};

const openScanHistoryDialog = () => {
  const history = localStorage.getItem('scanHistory');
  scanHistory.value = history ? JSON.parse(history) : [];
  scanHistoryDialog.value = true;
};

const onRowClick = (row) => {
  if (row.result === 'pending') {
    row.actual_quantity = row.system_quantity;
    saveItem(row);
  }
};

const exportDiffReport = async (task) => {
  const target = task || currentTask.value;
  if (!target) return;
  if (target.status !== 'completed') {
    ElMessage.warning(`任务"${target.name}"尚未完成（当前状态：${taskStatusText(target.status)}），完成盘点后即可导出报告`);
    return;
  }
  let items = taskItems.value;
  if (task) {
    items = await api.get(`/business/inventory/${task.id}/items`);
  }
  const diffItems = items.filter(i => i.result === 'diff' || i.result === 'pending');
  if (!diffItems.length) {
    ElMessage.info('没有差异数据可导出');
    return;
  }
  const data = diffItems.map((item, idx) => ({
    '序号': idx + 1,
    '资产编码': item.asset_code,
    '资产名称': item.asset_name,
    '类别': item.category_name,
    '存放地点': item.location_name,
    '系统数量': item.system_quantity,
    '实际数量': item.actual_quantity ?? 0,
    '差额': (item.actual_quantity ?? 0) - item.system_quantity,
    '盘点结果': item.result === 'diff' ? '差异' : '未盘点',
    '盘点时间': item.operated_at || '',
    '操作人': item.operator || ''
  }));
  const now = new Date().toISOString().slice(0, 10);
  await downloadRowsAsExcel(data, '差异报告', `盘点差异报告-${target.name}-${now}.xlsx`);
  ElMessage.success('差异报告已导出');
};

const completeTask = async () => {
  try {
    await ElMessageBox.confirm('确定完成盘点？完成后将锁定盘点数据，无法继续修改。', '完成盘点', { type: 'warning', confirmButtonText: '完成盘点' });
    await api.put(`/business/inventory/${currentTask.value.id}/complete`);
    ElMessage.success('盘点已完成');
    loadTasks();
    currentTask.value = null;
  } catch {}
};

const taskStatusText = (s) => s === 'completed' ? '已完成' : '进行中';

onMounted(loadTasks);

// ===== 单据删除入口：测试/误建单据可在图形界面直接清除 =====
const handleDeleteDoc = async (row: any) => {
  try {
    await ElMessageBox.confirm('确定删除该记录？此操作不可恢复。', '删除记录', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/business/inventory/${row.id}`);
    ElMessage.success('删除成功');
    loadTasks();
  } catch {}
};
</script>
