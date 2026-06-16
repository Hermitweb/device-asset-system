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
            <el-tag :type="actionTagType(row.action)" effect="plain">{{ row.action }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="target" label="操作对象" width="180" show-overflow-tooltip />
        <el-table-column prop="detail" label="详情" min-width="250" show-overflow-tooltip />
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
        style="margin-top: 15px; justify-content: flex-end"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Download, Delete } from '@element-plus/icons-vue';
import api from '../api';
import * as XLSX from 'xlsx';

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

const actionTagType = (action) => {
  if (!action) return 'info';
  if (action.includes('新增') || action.includes('创建') || action.includes('导入')) return 'success';
  if (action.includes('删除') || action.includes('清空') || action.includes('报废')) return 'danger';
  if (action.includes('编辑') || action.includes('更新') || action.includes('处理')) return 'warning';
  if (action.includes('审批') || action.includes('批准') || action.includes('完成')) return 'primary';
  return 'info';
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
    await ElMessageBox.confirm('确定删除该条日志？', '提示', { type: 'warning' });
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
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '操作日志');
    XLSX.writeFile(wb, `操作日志_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
