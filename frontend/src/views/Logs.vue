<template>
  <div>
    <div class="page-header">
      <span class="page-title">操作日志</span>
      <div>
        <el-button @click="exportData"><el-icon><Download /></el-icon> 导出</el-button>
        <el-popconfirm title="确定清空所有日志？此操作不可恢复！" @confirm="clearAll">
          <template #reference>
            <el-button type="danger"><el-icon><Delete /></el-icon> 清空日志</el-button>
          </template>
        </el-popconfirm>
      </div>
    </div>

    <div class="search-bar">
      <el-select v-model="filter.action" placeholder="操作类型" clearable style="width: 150px">
        <el-option v-for="a in actionOptions" :key="a" :label="a" :value="a" />
      </el-select>
      <el-input v-model="filter.keyword" placeholder="搜索操作人/对象/详情" clearable style="width: 220px" @keyup.enter="search" />
      <el-date-picker v-model="filter.start_date" type="date" placeholder="开始日期" value-format="YYYY-MM-DD" style="width: 150px" />
      <el-date-picker v-model="filter.end_date" type="date" placeholder="结束日期" value-format="YYYY-MM-DD" style="width: 150px" />
      <el-button type="primary" @click="search">查询</el-button>
      <el-button @click="reset">重置</el-button>
    </div>

    <div class="card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="70" align="center" />
        <el-table-column prop="user_name" label="操作人" width="120" />
        <el-table-column prop="action" label="操作" width="130">
          <template #default="{ row }">
            <el-tag :type="actionTagType(row.action).type" :effect="actionTagType(row.action).effect" class="action-tag">{{ row.action }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="target" label="操作对象" min-width="140" show-overflow-tooltip />
        <el-table-column prop="detail" label="详情" min-width="250" show-overflow-tooltip>
          <template #default="{ row }">
            <span :class="['detail-cell', { 'detail-empty': !formatDetail(row.detail).text }]" :title="formatDetail(row.detail).raw">
              {{ formatDetail(row.detail).text }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="操作时间" width="170" />
        <el-table-column label="操作" width="90" fixed="right" align="center">
          <template #default="{ row }">
            <el-button size="small" type="danger" link @click="handleDelete(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-model:current-page="filter.page"
        v-model:page-size="filter.page_size"
        :page-sizes="[10, 20, 50, 100]"
        :total="total"
        layout="total, sizes, prev, pager, next, jumper"
        @size-change="search"
        @current-change="search"
        style="margin-top:15px; justify-content: flex-end"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Download, Delete } from '@element-plus/icons-vue';
import api from '../api';
import { downloadRowsAsExcel } from '../utils/excel';

const list = ref([]);
const total = ref(0);
const loading = ref(false);
const actionOptions = ref([]);

const filter = reactive({
  action: '',
  keyword: '',
  start_date: '',
  end_date: '',
  page: 1,
  page_size: 20
});

// 语义分级：按"操作后果的破坏性"配色，而非按动词机械映射。
// danger 实心=不可逆破坏性；warning 浅色=普通变更；info/success 浅色=中性/成功。
const actionTagType = (action) => {
  if (!action) return { type: 'info', effect: 'plain' };
  if (action.includes('清空') || action.includes('彻底删除') || action.includes('重置') || action.includes('移除')) {
    return { type: 'danger', effect: 'dark' }; // 不可逆破坏性：实心红强调
  }
  if (action.includes('删除') || action.includes('报废')) {
    return { type: 'danger', effect: 'plain' }; // 一般删除：浅红
  }
  if (action.includes('编辑') || action.includes('更新') || action.includes('修改') || action.includes('处理')) {
    return { type: 'warning', effect: 'plain' }; // 普通变更：浅橙
  }
  if (action.includes('新增') || action.includes('创建') || action.includes('导入')) {
    return { type: 'success', effect: 'plain' }; // 创建类：浅绿
  }
  return { type: 'info', effect: 'plain' }; // 审批/完成/其他：中性蓝灰
};

// 详情格式化：把原始 JSON / null 转成人类可读文案，避免向用户暴露技术细节。
const formatDetail = (detail) => {
  const raw = detail == null ? '' : String(detail);
  if (!raw || raw === 'null' || raw === 'undefined') return { text: '—', raw: '' };
  // 形如 ["imported":1,"updated":0,...] 的伪 JSON / 真 JSON
  try {
    let json = raw;
    if (/^\[.*\]$/.test(raw)) json = '{' + raw.slice(1, -1) + '}';
    const obj = JSON.parse(json);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      const labelMap = { imported: '导入', updated: '更新', skipped: '跳过', mode: '模式', deleted: '删除', count: '数量' };
      const parts = Object.entries(obj).map(([k, v]) => `${labelMap[k] || k} ${v}`);
      return { text: parts.join(' · '), raw };
    }
  } catch {}
  return { text: raw, raw };
};

const loadActions = async () => {
  try {
    actionOptions.value = await api.get('/business/logs/actions');
  } catch {}
};

const search = async () => {
  loading.value = true;
  try {
    const { total: t, list: l } = await api.get('/business/logs', { params: filter });
    total.value = t;
    list.value = l;
  } catch (e) {
    console.error('load logs error:', e?.response?.config?.url, e?.response?.status);
  } finally {
    loading.value = false;
  }
};

const reset = () => {
  filter.action = '';
  filter.keyword = '';
  filter.start_date = '';
  filter.end_date = '';
  filter.page = 1;
  search();
};

const handleDelete = async (id) => {
  try {
    await ElMessageBox.confirm('确定删除该条日志？此操作不可恢复。', '删除日志', { type: 'error', confirmButtonText: '删除', confirmButtonClass: 'el-button--danger' });
    await api.delete(`/business/logs/${id}`);
    ElMessage.success('删除成功');
    search();
  } catch {}
};

const clearAll = async () => {
  try {
    await api.delete('/business/logs');
    ElMessage.success('日志已清空');
    search();
  } catch {}
};

const exportData = async () => {
  try {
    const all = await api.get('/business/logs', { params: { ...filter, page: 1, page_size: total.value } });
    const rows = (all.list || []).map(l => ({
      ID: l.id,
      操作人: l.user_name || '',
      操作类型: l.action || '',
      操作对象: l.target || '',
      详情: l.detail || '',
      操作时间: l.created_at || ''
    }));
    await downloadRowsAsExcel(rows, '操作日志', `操作日志_${new Date().toISOString().slice(0, 10)}.xlsx`);
    ElMessage.success('导出成功');
  } catch (e) {
    ElMessage.error('导出失败');
  }
};

onMounted(() => {
  loadActions();
  search();
});
</script>

<style scoped>
.action-tag {
  font-weight: var(--font-weight-medium);
}
.detail-cell {
  font-family: var(--font-family);
  color: var(--text-regular);
}
.detail-empty {
  color: var(--text-placeholder);
}
</style>
