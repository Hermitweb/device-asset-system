<template>
  <div>
    <WarningBanner />
    
    <el-row :gutter="20">
      <el-col :span="6">
        <div class="card stat-card">
          <div class="stat-value">{{ summary.totalAssets || 0 }}</div>
          <div class="stat-label">资产总数</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="card stat-card">
          <div class="stat-value">¥{{ formatMoney(summary.totalValue || 0) }}</div>
          <div class="stat-label">资产总值</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="card stat-card">
          <div class="stat-value">{{ formatStatus(summary.byStatus, 'in_use') }}</div>
          <div class="stat-label">正常使用</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="card stat-card">
          <div class="stat-value">{{ formatStatus(summary.byStatus, 'idle') }}</div>
          <div class="stat-label">闲置资产</div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20">
      <el-col :span="12">
        <div class="card">
          <h3 class="card-title">资产类别分布</h3>
          <el-table :data="summary.byCategory || []" stripe>
            <el-table-column prop="name" label="类别" />
            <el-table-column prop="count" label="数量" />
            <el-table-column label="占比">
              <template #default="{ row }">
                <el-progress :percentage="getPercentage(row.count)" />
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="card">
          <h3 class="card-title">部门资产分布</h3>
          <el-table :data="summary.byDepartment || []" stripe>
            <el-table-column prop="name" label="部门" />
            <el-table-column prop="count" label="数量" />
            <el-table-column label="占比">
              <template #default="{ row }">
                <el-progress :percentage="getPercentage(row.count)" status="success" />
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
    </el-row>

    <div class="card">
      <div class="page-header">
        <span class="page-title">最近资产</span>
        <el-button type="primary" @click="$router.push('/assets')">查看全部</el-button>
      </div>
      <el-table :data="recentAssets" stripe>
        <el-table-column prop="asset_code" label="资产编码" width="120" />
        <el-table-column prop="name" label="资产名称" show-overflow-tooltip />
        <el-table-column prop="category_name" label="类别" width="100" />
        <el-table-column prop="department_name" label="部门" width="120" />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag v-if="statusTag(row.status)" :type="statusTag(row.status)">{{ statusText(row.status) }}</el-tag>
            <span v-else>{{ statusText(row.status) }}</span>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '../api';
import WarningBanner from '../components/WarningBanner.vue';

const summary = ref({});
const recentAssets = ref([]);

const fetchData = async () => {
  try {
    summary.value = await api.get('/business/reports/summary');
    const res = await api.get('/assets', { params: { page: 1, page_size: 8 } });
    recentAssets.value = res.list;
  } catch {}
};

const formatMoney = (v) => Number(v).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
const formatStatus = (list, s) => (list?.find(i => i.status === s)?.count) || 0;
const getPercentage = (count) => {
  const total = summary.value.totalAssets || 1;
  return Math.round((count / total) * 100);
};
const statusText = (s) => ({ in_use: '正常使用', idle: '闲置', repair: '维修中', scrapped: '已报废', transferred: '已调拨' }[s] || s);
const statusTag = (s) => ({ in_use: 'success', idle: 'info', repair: 'warning', scrapped: 'danger' }[s]);

onMounted(fetchData);
</script>

<style scoped>
.card-title {
  margin: 0 0 15px;
  font-size: 16px;
  color: #303133;
}
</style>
