<template>
  <div>
    <WarningBanner />
    
    <el-row :gutter="20">
      <el-col :xs="12" :sm="12" :md="6" :lg="6">
        <div class="card stat-card">
          <div class="stat-value">{{ summary.totalAssets || 0 }}</div>
          <div class="stat-label">资产总数</div>
        </div>
      </el-col>
      <el-col :xs="12" :sm="12" :md="6" :lg="6">
        <div class="card stat-card">
          <div class="stat-value">¥{{ formatMoney(summary.totalValue || 0) }}</div>
          <div class="stat-label">资产总值</div>
        </div>
      </el-col>
      <el-col :xs="12" :sm="12" :md="6" :lg="6">
        <div class="card stat-card">
          <div class="stat-value">{{ formatStatus(summary.byStatus, 'in_use') }}</div>
          <div class="stat-label">正常使用</div>
        </div>
      </el-col>
      <el-col :xs="12" :sm="12" :md="6" :lg="6">
        <div class="card stat-card">
          <div class="stat-value">{{ formatStatus(summary.byStatus, 'idle') }}</div>
          <div class="stat-label">闲置资产</div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="distribution-row">
      <el-col :xs="24" :sm="24" :md="12" :lg="12">
        <div class="card distribution-card">
          <h3 class="card-title">资产类别分布</h3>
          <el-table :data="summary.byCategory || []" stripe>
            <el-table-column prop="name" label="类别" />
            <el-table-column prop="count" label="数量" />
            <el-table-column label="占比">
              <template #default="{ row }">
                  <el-progress :percentage="getPercentage(row.count)" :stroke-width="8" />
                </template>
              </el-table-column>
          </el-table>
        </div>
      </el-col>
      <el-col :xs="24" :sm="24" :md="12" :lg="12">
        <div class="card distribution-card">
          <h3 class="card-title">部门资产分布</h3>
          <el-table :data="summary.byDepartment || []" stripe>
            <el-table-column prop="name" label="部门" />
            <el-table-column prop="count" label="数量" />
            <el-table-column label="占比">
              <template #default="{ row }">
                  <el-progress :percentage="getPercentage(row.count)" :stroke-width="8" />
                </template>
              </el-table-column>
          </el-table>
        </div>
      </el-col>
    </el-row>

    <div class="card">
      <div class="page-header">
        <span class="card-title">最近资产</span>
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

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import api from '../api';
import WarningBanner from '../components/WarningBanner.vue';
import type { AssetSummary, AssetItem } from '../types';

interface SummaryData {
  totalAssets: number;
  totalValue: number;
  byStatus: Array<{ status: 'in_use' | 'idle' | 'repair' | 'scrapped' | 'transferred'; count: number }>;
  byCategory: Array<{ name: string; count: number }>;
  byDepartment: Array<{ name: string; count: number }>;
}

const summary = ref<SummaryData>({} as SummaryData);
const recentAssets = ref<AssetItem[]>([]);

const fetchData = async () => {
  try {
    summary.value = await api.get('/business/reports/summary');
    const res = await api.get('/assets', { params: { page: 1, page_size: 8 } });
    recentAssets.value = res.list;
  } catch {}
};

const formatMoney = (v: number): string => Number(v).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
const formatStatus = (list: Array<{ status: 'in_use' | 'idle' | 'repair' | 'scrapped' | 'transferred'; count: number }>, s: 'in_use' | 'idle' | 'repair' | 'scrapped' | 'transferred'): number => (list?.find(i => i.status === s)?.count) || 0;
const getPercentage = (count: number): number => {
  const total = summary.value.totalAssets || 1;
  return Math.round((count / total) * 100);
};
const statusText = (s: string | undefined): string => ({ in_use: '正常使用', idle: '闲置', repair: '维修中', scrapped: '已报废', transferred: '已调拨' }[s || ''] || s || '');
const statusTag = (s: string | undefined): string | undefined => ({ in_use: 'success', idle: 'info', repair: 'warning', scrapped: 'danger' }[s || '']);

onMounted(fetchData);
</script>

<style scoped>
.card-title {
  margin:0 0 var(--spacing-sm);
  font-size: var(--font-size-lg);
  color: var(--text-primary);
}

/* 两张分布卡等高，底边对齐 */
.distribution-row {
  align-items: stretch;
}
.distribution-card {
  height: 100%;
}
</style>

