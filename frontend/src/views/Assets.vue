<template>
  <div>
    <div class="page-header">
      <span class="page-title">资产管理</span>
      <div>
        <el-button @click="handleExport"><el-icon><Download /></el-icon> 导出</el-button>
        <el-button type="primary" @click="$router.push('/assets/new')"><el-icon><Plus /></el-icon> 新增资产</el-button>
      </div>
    </div>

    <div class="search-bar">
      <el-input v-model="filters.keyword" placeholder="搜索资产名称/编码" style="width: 250px" clearable />
      <el-select v-model="filters.category_id" placeholder="资产类别" clearable filterable style="width: 150px">
        <el-option v-for="c in categories" :key="c.id" :label="c.name" :value="c.id" />
      </el-select>
      <el-select v-model="filters.department_id" placeholder="使用部门" clearable filterable style="width: 150px">
        <el-option v-for="d in departments" :key="d.id" :label="d.name" :value="d.id" />
      </el-select>
      <el-select v-model="filters.status" placeholder="资产状态" clearable style="width: 130px">
        <el-option label="正常使用" value="in_use" />
        <el-option label="闲置" value="idle" />
        <el-option label="维修中" value="repair" />
        <el-option label="已报废" value="scrapped" />
      </el-select>
      <el-button type="primary" @click="loadData">查询</el-button>
      <el-button @click="resetFilters">重置</el-button>
    </div>

    <div class="card">
      <div class="batch-bar" v-if="selectedRows.length > 0">
        <span class="batch-info">已选择 <strong>{{ selectedRows.length }}</strong> 项</span>
        <el-button size="small" @click="clearSelection">清除选择</el-button>
        <el-divider direction="vertical" />
        <span>批量操作：</span>
        <el-select v-model="batchStatus" placeholder="修改状态" style="width: 120px" size="small" @change="handleBatchStatus">
          <el-option label="正常使用" value="in_use" />
          <el-option label="闲置" value="idle" />
          <el-option label="维修中" value="repair" />
          <el-option label="已报废" value="scrapped" />
        </el-select>
        <el-select v-model="batchDepartment" placeholder="修改部门" style="width: 130px" size="small" clearable @change="handleBatchDepartment">
          <el-option v-for="d in departments" :key="d.id" :label="d.name" :value="d.id" />
        </el-select>
        <el-button size="small" @click="showTagDialog = true">标签管理</el-button>
        <el-button size="small" type="danger" @click="handleBatchDelete">批量删除</el-button>
      </div>
      <el-table 
        :data="list" 
        v-loading="loading" 
        stripe 
        border
        @selection-change="handleSelectionChange"
      >
        <el-table-column type="selection" width="50" />
        <el-table-column prop="asset_code" label="资产编码" width="110" fixed />
        <el-table-column prop="card_code" label="卡片编码" width="110" />
        <el-table-column prop="name" label="资产名称" show-overflow-tooltip min-width="150" />
        <el-table-column prop="specification" label="规格型号" show-overflow-tooltip width="140" />
        <el-table-column prop="category_name" label="类别" width="90" />
        <el-table-column prop="department_name" label="部门" width="110" />
        <el-table-column prop="user_name" label="使用人" width="110" show-overflow-tooltip />
        <el-table-column prop="location_name" label="存放地点" width="130" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)" effect="plain">{{ statusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="unit" label="单位" width="60" />
        <el-table-column prop="book_quantity" label="账存" width="60" />
        <el-table-column prop="actual_quantity" label="实存" width="60" />
        <el-table-column prop="original_value" label="原值" width="100">
          <template #default="{ row }">¥{{ row.original_value || 0 }}</template>
        </el-table-column>
        <el-table-column prop="purchase_date" label="购置日期" width="110" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="$router.push(`/assets/${row.id}`)">详情</el-button>
            <el-button size="small" type="warning" link @click="$router.push(`/assets/${row.id}/edit`)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination
        v-model:current-page="filters.page"
        v-model:page-size="filters.page_size"
        :total="total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="loadData"
        @current-change="loadData"
        style="margin-top: 15px; justify-content: flex-end"
      />
    </div>

    <el-dialog v-model="showExportDialog" title="导出资产清单" width="var(--dialog-w-md)">
      <div class="export-info">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="导出数量">{{ total }} 条记录</el-descriptions-item>
          <el-descriptions-item label="文件格式">Excel (.xlsx)</el-descriptions-item>
        </el-descriptions>
      </div>
      <div class="export-fields">
        <div class="fields-header">
          <span>选择导出字段（已选 {{ selectedFields.length }} / {{ exportFields.length }}）</span>
          <div>
            <el-button link type="primary" @click="selectAllFields">全选</el-button>
            <el-button link type="primary" @click="invertFields">反选</el-button>
            <el-button link type="info" @click="resetFields">重置</el-button>
          </div>
        </div>
        <el-checkbox-group v-model="selectedFields" class="fields-grid">
          <el-checkbox
            v-for="f in exportFields"
            :key="f.key"
            :value="f.key"
            :label="f.label"
          />
        </el-checkbox-group>
        <div v-if="selectedFields.length === 0" class="fields-empty">
          <el-alert type="warning" :closable="false" show-icon>
            请至少选择一个字段
          </el-alert>
        </div>
      </div>
      <template #footer>
        <el-button @click="showExportDialog = false">取消</el-button>
        <el-button type="primary" @click="doExport">
          确认导出
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showTagDialog" title="标签管理" width="var(--dialog-w-sm)">
      <div class="tag-dialog">
        <div class="tag-section">
          <h4>现有标签</h4>
          <div v-if="availableTags.length > 0" class="tags-list">
            <el-tag 
              v-for="tag in availableTags" 
              :key="tag" 
              class="tag-item"
              :type="selectedTags.includes(tag) ? 'primary' : 'info'"
              @click="toggleTag(tag)"
            >
              {{ tag }}
            </el-tag>
          </div>
          <el-empty v-else description="暂无标签，请输入新标签" :image-size="60" />
        </div>
        <div class="tag-section">
          <h4>添加新标签</h4>
          <div class="tag-input">
            <el-input v-model="newTag" placeholder="输入标签名称" style="flex: 1" />
            <el-button type="primary" @click="addTag">添加</el-button>
          </div>
        </div>
        <div class="tag-section">
          <h4>已选标签（将应用到 {{ selectedRows.length }} 个资产）</h4>
          <div class="tags-list">
            <el-tag v-for="tag in selectedTags" :key="tag" type="primary" closable @close="removeSelectedTag(tag)">
              {{ tag }}
            </el-tag>
            <span v-if="selectedTags.length === 0" class="no-tags">未选择任何标签</span>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="showTagDialog = false">取消</el-button>
        <el-button type="primary" @click="applyTags">应用标签</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Download } from '@element-plus/icons-vue';
import api from '../api';

const router = useRouter();
const list = ref([]);
const total = ref(0);
const loading = ref(false);
const categories = ref([]);
const departments = ref([]);
const showExportDialog = ref(false);
const exportFields = ref([]);
const selectedFields = ref([]);
const selectedRows = ref([]);
const batchStatus = ref('');
const batchDepartment = ref('');
const showTagDialog = ref(false);
const newTag = ref('');
const availableTags = ref([]);
const selectedTags = ref([]);

const filters = reactive({
  keyword: '',
  category_id: '',
  department_id: '',
  status: '',
  page: 1,
  page_size: 20
});

const selectedIds = computed(() => selectedRows.value.map(r => r.id));

const loadData = async () => {
  loading.value = true;
  try {
    const res = await api.get('/assets', { params: filters });
    list.value = res.list;
    total.value = res.total;
  } finally {
    loading.value = false;
  }
};

const loadMaster = async () => {
  try {
    const [c, d] = await Promise.all([
      api.get('/master/categories'),
      api.get('/departments')
    ]);
    categories.value = c;
    departments.value = d;
  } catch {}
};

const loadTags = async () => {
  try {
    const res = await api.get('/batch/assets/tags');
    availableTags.value = res.tags || [];
  } catch {}
};

const resetFilters = () => {
  filters.keyword = '';
  filters.category_id = '';
  filters.department_id = '';
  filters.status = '';
  filters.page = 1;
  loadData();
};

const handleSelectionChange = (rows) => {
  selectedRows.value = rows;
};

const clearSelection = () => {
  selectedRows.value = [];
  batchStatus.value = '';
  batchDepartment.value = '';
};

const handleBatchStatus = async (status) => {
  if (!status || selectedIds.value.length === 0) return;
  try {
    await ElMessageBox.confirm(`确定将 ${selectedIds.value.length} 个资产的状态修改为「${statusText(status)}」吗？`, '批量修改状态', { type: 'warning', confirmButtonText: '确认修改' });
    const res = await api.post('/batch/assets/status', { asset_ids: selectedIds.value, status });
    ElMessage.success(res.message || '批量更新成功');
    loadData();
    clearSelection();
  } catch {}
};

const handleBatchDepartment = async (deptId) => {
  if (!deptId || selectedIds.value.length === 0) return;
  const dept = departments.value.find(d => d.id === deptId);
  try {
    await ElMessageBox.confirm(`确定将 ${selectedIds.value.length} 个资产的部门修改为「${dept?.name}」吗？`, '批量修改部门', { type: 'warning', confirmButtonText: '确认修改' });
    const res = await api.post('/batch/assets/department', { asset_ids: selectedIds.value, department_id: deptId });
    ElMessage.success(res.message || '批量更新成功');
    loadData();
    clearSelection();
  } catch {}
};

const handleBatchDelete = async () => {
  if (selectedIds.value.length === 0) return;
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selectedIds.value.length} 个资产吗？此操作不可恢复！`, '批量删除资产', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    const res = await api.post('/batch/assets/delete', { asset_ids: selectedIds.value });
    ElMessage.success(res.message || '批量删除成功');
    loadData();
    clearSelection();
  } catch {}
};

const toggleTag = (tag) => {
  const idx = selectedTags.value.indexOf(tag);
  if (idx > -1) {
    selectedTags.value.splice(idx, 1);
  } else {
    selectedTags.value.push(tag);
  }
};

const addTag = () => {
  if (!newTag.value.trim()) return;
  if (!availableTags.value.includes(newTag.value.trim())) {
    availableTags.value.push(newTag.value.trim());
  }
  if (!selectedTags.value.includes(newTag.value.trim())) {
    selectedTags.value.push(newTag.value.trim());
  }
  newTag.value = '';
};

const removeSelectedTag = (tag) => {
  const idx = selectedTags.value.indexOf(tag);
  if (idx > -1) selectedTags.value.splice(idx, 1);
};

const applyTags = async () => {
  if (selectedIds.value.length === 0) return;
  try {
    const res = await api.post('/batch/assets/tag', {
      asset_ids: selectedIds.value,
      tag_name: selectedTags.value.join(','),
      action: 'set'
    });
    ElMessage.success('标签应用成功');
    showTagDialog.value = false;
    loadData();
    clearSelection();
  } catch (e) {
    ElMessage.error(e.message || '操作失败');
  }
};

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(`确定删除资产「${row.name}」吗？此操作不可恢复。`, '删除资产', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/assets/${row.id}`);
    ElMessage.success('删除成功');
    loadData();
  } catch {}
};

const handleExport = async () => {
  try {
    const fields = await api.get('/data/fields');
    exportFields.value = fields;
    selectedFields.value = fields.map(f => f.key);
    showExportDialog.value = true;
  } catch (e) {
    ElMessage.error('加载导出字段失败');
  }
};

const selectAllFields = () => {
  selectedFields.value = exportFields.value.map(f => f.key);
};

const invertFields = () => {
  selectedFields.value = exportFields.value
    .filter(f => f.key !== 'asset_code' && !selectedFields.value.includes(f.key))
    .map(f => f.key);
  if (!selectedFields.value.includes('asset_code')) {
    selectedFields.value.unshift('asset_code');
  }
};

const resetFields = () => {
  selectedFields.value = exportFields.value.map(f => f.key);
};

const doExport = () => {
  if (selectedFields.value.length === 0) {
    ElMessage.warning('请至少选择一个导出字段');
    return;
  }
  const params = new URLSearchParams();
  params.set('fields', selectedFields.value.join(','));
  if (filters.keyword) params.set('keyword', filters.keyword);
  if (filters.category_id) params.set('category_id', filters.category_id);
  if (filters.department_id) params.set('department_id', filters.department_id);
  if (filters.status) params.set('status', filters.status);
  // 浏览器导航会自动携带 HttpOnly Cookie，无需在 URL 中拼接 token
  const url = `/api/data/export?${params.toString()}`;
  showExportDialog.value = false;
  window.open(url, '_blank');
};

const statusMap = {
  in_use: { text: '正常使用', tag: 'success' },
  idle: { text: '闲置', tag: 'info' },
  repair: { text: '维修中', tag: 'warning' },
  scrapped: { text: '已报废', tag: 'danger' },
  transferred: { text: '已调拨', tag: '' },
  '正常使用': { text: '正常使用', tag: 'success' },
  '未使用': { text: '未使用', tag: 'info' },
  '闲置': { text: '闲置', tag: 'info' },
  '维修中': { text: '维修中', tag: 'warning' },
  '已报废': { text: '已报废', tag: 'danger' },
  '已调拨': { text: '已调拨', tag: '' }
};
const statusText = (s) => (statusMap[s]?.text) || s || '-';
const statusTag = (s) => (statusMap[s]?.tag) || 'info';

onMounted(() => { loadMaster(); loadData(); loadTags(); });
</script>

<style scoped>
.batch-bar {
  background: var(--primary-color-light);
  border: 1px solid var(--border-color-primary-tint);
  border-radius: 4px;
  padding:var(--spacing-1_5) var(--spacing-md);
  margin-bottom:var(--spacing-md);
  display: flex;
  align-items: center;
  gap:var(--spacing-1_5);
  flex-wrap: wrap;
}

.batch-info strong {
  color: var(--primary-color);
  font-size: var(--font-size-lg);
}

.export-info {
  margin-bottom:var(--spacing-md);
}

.export-fields {
  margin:var(--spacing-md) 0 0;
}

.fields-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom:var(--spacing-1_5);
  padding-bottom:var(--spacing-sm);
  border-bottom: 1px solid var(--border-color-lighter);
}

.fields-header span {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--text-primary);
}

.fields-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap:var(--spacing-sm) var(--spacing-md);
  padding:var(--spacing-1_5);
  background: var(--bg-color-base);
  border-radius: 4px;
  border: 1px solid var(--border-color-lighter);
}

.fields-grid :deep(.el-checkbox) {
  margin-right:0;
}

.fields-empty {
  margin-top:15px;
}

.tag-dialog {
  padding:var(--spacing-1_5) 0 0;
}

.tag-section {
  margin-bottom:var(--spacing-md);
}

.tag-section h4 {
  margin:0 0 var(--spacing-sm);
  font-size: var(--font-size-base);
  color: var(--text-regular);
}

.tags-list {
  display: flex;
  flex-wrap: wrap;
  gap:var(--spacing-sm);
}

.tag-item {
  cursor: pointer;
  user-select: none;
  transition: all 0.2s;
}

.tag-item:hover {
  opacity: 0.8;
}

.tag-input {
  display: flex;
  gap:var(--spacing-sm);
}

.no-tags {
  color: var(--text-placeholder);
  font-size: var(--font-size-sm);
}
</style>















