<template>
  <div>
    <div class="page-header">
      <span class="page-title">统计报表</span>
      <div>
        <el-select v-model="reportType" placeholder="报表类型" style="width: 150px" @change="handleReportTypeChange">
          <el-option label="综合概览" value="summary" />
          <el-option label="自定义报表" value="custom" />
        </el-select>
        <el-button @click="fetchData"><el-icon><Refresh /></el-icon> 刷新</el-button>
        <el-button type="success" @click="handleExport"><el-icon><Download /></el-icon> 导出</el-button>
      </div>
    </div>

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
          <div class="stat-value">{{ totalCategories }}</div>
          <div class="stat-label">资产类别</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="card stat-card">
          <div class="stat-value">{{ summary.byStatus?.find(s => s.status === 'in_use')?.count || 0 }}</div>
          <div class="stat-label">正常使用</div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-top: 20px">
      <el-col :span="12">
        <div class="card">
          <h3 class="card-title">资产状态分布</h3>
          <div ref="statusChartRef" class="chart-container"></div>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="card">
          <h3 class="card-title">资产类别分布</h3>
          <div ref="categoryChartRef" class="chart-container"></div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-top: 20px">
      <el-col :span="24">
        <div class="card">
          <h3 class="card-title">月度新增资产趋势</h3>
          <div ref="trendChartRef" class="chart-container-large"></div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-top: 20px">
      <el-col :span="12">
        <div class="card">
          <h3 class="card-title">部门资产分布</h3>
          <div ref="deptChartRef" class="chart-container"></div>
        </div>
      </el-col>
      <el-col :span="12">
        <div class="card">
          <h3 class="card-title">资产价值分析</h3>
          <div ref="valueChartRef" class="chart-container"></div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-top: 20px" v-if="reportType === 'custom'">
      <el-col :span="24">
        <div class="card">
          <h3 class="card-title">自定义报表</h3>
          <div class="custom-report-bar">
            <span>分组方式:</span>
            <el-select v-model="customGroupBy" style="width: 120px" @change="fetchCustomData">
              <el-option label="按状态" value="status" />
              <el-option label="按类别" value="category" />
              <el-option label="按部门" value="department" />
            </el-select>
            <span>资产状态:</span>
            <el-select v-model="customStatus" clearable style="width: 120px" @change="fetchCustomData">
              <el-option label="正常使用" value="in_use" />
              <el-option label="闲置" value="idle" />
              <el-option label="维修中" value="repair" />
              <el-option label="已报废" value="scrapped" />
            </el-select>
          </div>
          <el-table :data="customReportData" stripe border>
            <el-table-column prop="group_name" :label="getGroupLabel()" />
            <el-table-column prop="count" label="资产数量" />
            <el-table-column prop="total_value" label="资产总值">
              <template #default="{ row }">¥{{ formatMoney(row.total_value || 0) }}</template>
            </el-table-column>
          </el-table>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts"
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue';
import { Download, Refresh } from '@element-plus/icons-vue';
import * as echarts from 'echarts';
import api from '../api';

const summary = ref({});
const reportType = ref('summary');
const customGroupBy = ref('status');
const customStatus = ref('');
const customReportData = ref([]);

const statusChartRef = ref(null);
const categoryChartRef = ref(null);
const trendChartRef = ref(null);
const deptChartRef = ref(null);
const valueChartRef = ref(null);

let statusChart = null;
let categoryChart = null;
let trendChart = null;
let deptChart = null;
let valueChart = null;

const statusText = (s) => ({ in_use: '正常使用', idle: '闲置', repair: '维修中', scrapped: '已报废', transferred: '已调拨' }[s] || s);
const statusColorMap = { in_use: '#67C23A', idle: '#909399', repair: '#E6A23C', scrapped: '#F56C6C' };

const totalCategories = computed(() => (summary.value.byCategory || []).length);

const initCharts = () => {
  // 幂等初始化：刷新按钮会重复调用 fetchData，必须复用已有实例，
  // 否则每次点击都在同一 DOM 上叠加 echarts 实例（警告 + 泄漏）
  if (statusChartRef.value) {
    statusChart = echarts.getInstanceByDom(statusChartRef.value) || echarts.init(statusChartRef.value);
  }
  if (categoryChartRef.value) {
    categoryChart = echarts.getInstanceByDom(categoryChartRef.value) || echarts.init(categoryChartRef.value);
  }
  if (trendChartRef.value) {
    trendChart = echarts.getInstanceByDom(trendChartRef.value) || echarts.init(trendChartRef.value);
  }
  if (deptChartRef.value) {
    deptChart = echarts.getInstanceByDom(deptChartRef.value) || echarts.init(deptChartRef.value);
  }
  if (valueChartRef.value) {
    valueChart = echarts.getInstanceByDom(valueChartRef.value) || echarts.init(valueChartRef.value);
  }
  window.addEventListener('resize', handleResize);
};

const handleResize = () => {
  [statusChart, categoryChart, trendChart, deptChart, valueChart].forEach(chart => {
    if (chart) chart.resize();
  });
};

const updateStatusChart = () => {
  if (!statusChart) return;
  const data = (summary.value.byStatus || []).map(item => ({
    name: statusText(item.status),
    value: item.count,
    itemStyle: { color: statusColorMap[item.status] }
  }));
  
  statusChart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { orient: 'horizontal', bottom: 0 },
    series: [{
      type: 'pie',
      radius: ['40%', '70%'],
      avoidLabelOverlap: false,
      label: { show: true, formatter: '{b}: {c}' },
      data: data
    }]
  });
};

const updateCategoryChart = () => {
  if (!categoryChart) return;
  const data = (summary.value.byCategory || []).map(item => ({
    name: item.name,
    value: item.count
  }));
  
  categoryChart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    series: [{
      type: 'pie',
      roseType: 'area',
      label: { show: true, formatter: '{b}: {c}' },
      data: data,
      itemStyle: {
        color: (params) => {
          const colors = ['#5470C6', '#91CC75', '#EE6666', '#FAC858', '#73C0DE', '#3BA272'];
          return colors[params.dataIndex % colors.length];
        }
      }
    }]
  });
};

const updateTrendChart = async () => {
  if (!trendChart) return;
  try {
    const trendData = await api.get('/reports/trend?months=12');
    const months = trendData.map(d => d.month);
    const counts = trendData.map(d => d.count);
    
    trendChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: { type: 'category', boundaryGap: false, data: months },
      yAxis: { type: 'value', name: '资产数量' },
      series: [{
        name: '新增资产',
        type: 'line',
        data: counts,
        smooth: true,
        areaStyle: { color: 'rgba(64, 158, 255, 0.2)' },
        lineStyle: { color: '#409EFF', width: 2 },
        itemStyle: { color: '#409EFF' }
      }]
    });
  } catch (e) {
    console.error('Failed to load trend data:', e);
  }
};

const updateDeptChart = () => {
  if (!deptChart) return;
  const data = summary.value.byDepartment || [];
  
  deptChart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category', data: data.map(d => d.name), axisLabel: { rotate: 30 } },
    yAxis: { type: 'value', name: '资产数量' },
    series: [{
      name: '资产数量',
      type: 'bar',
      data: data.map(d => d.count),
      itemStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: '#409EFF' },
          { offset: 1, color: '#79BBFF' }
        ])
      }
    }]
  });
};

const updateValueChart = async () => {
  if (!valueChart) return;
  try {
    const valueData = await api.get('/reports/value-analysis');
    const categories = (valueData.by_category || []).map(d => d.category);
    const originalValues = (valueData.by_category || []).map(d => d.original_value);
    const netValues = (valueData.by_category || []).map(d => d.net_value);
    
    valueChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: ['原值', '净值'] },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: { type: 'category', data: categories, axisLabel: { rotate: 30 } },
      yAxis: { type: 'value', name: '金额(元)' },
      series: [
        {
          name: '原值',
          type: 'bar',
          data: originalValues,
          itemStyle: { color: '#5470C6' }
        },
        {
          name: '净值',
          type: 'bar',
          data: netValues,
          itemStyle: { color: '#91CC75' }
        }
      ]
    });
  } catch (e) {
    console.error('Failed to load value data:', e);
  }
};

const fetchData = async () => {
  try {
    summary.value = await api.get('/business/reports/summary');
    await nextTick();
    initCharts();
    updateStatusChart();
    updateCategoryChart();
    updateDeptChart();
    updateTrendChart();
    updateValueChart();
  } catch (e) {
    console.error('Failed to fetch data:', e);
  }
};

const fetchCustomData = async () => {
  try {
    const params = { group_by: customGroupBy.value };
    if (customStatus.value) {
      params.status = customStatus.value;
    }
    const data = await api.get('/reports/custom', { params });
    customReportData.value = data;
  } catch (e) {
    console.error('Failed to fetch custom data:', e);
  }
};

const handleReportTypeChange = (type) => {
  if (type === 'custom') {
    fetchCustomData();
  }
};

const getGroupLabel = () => {
  const labels = { status: '状态', category: '类别', department: '部门' };
  return labels[customGroupBy.value] || '分组';
};

const formatMoney = (v) => Number(v).toLocaleString('zh-CN', { maximumFractionDigits: 2 });

const handleExport = () => {
  // 浏览器导航会自动携带 HttpOnly Cookie，无需在 URL 中拼接 token
  window.open('/api/data/export', '_blank');
};

onMounted(() => {
  fetchData();
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  [statusChart, categoryChart, trendChart, deptChart, valueChart].forEach(chart => {
    if (chart) chart.dispose();
  });
});
</script>

<style scoped>
.card-title {
  margin: 0 0 15px;
  font-size: 16px;
  color: #303133;
}

.chart-container {
  width: 100%;
  height: 300px;
}

.chart-container-large {
  width: 100%;
  height: 350px;
}

.custom-report-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px;
  background: #f5f7fa;
  border-radius: 4px;
}
</style>