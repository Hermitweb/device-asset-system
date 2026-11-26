<template>
  <div class="card" v-loading="loading">
    <div class="page-header">
      <span class="page-title">资产详情</span>
      <div>
        <el-button @click="$router.back()">返回</el-button>
        <el-button type="primary" @click="$router.push(`/assets/${asset.id}/edit`)">编辑</el-button>
      </div>
    </div>

    <el-descriptions :column="3" border v-if="asset.id">
      <el-descriptions-item label="资产编码">{{ asset.asset_code }}</el-descriptions-item>
      <el-descriptions-item label="卡片编码">{{ asset.card_code }}</el-descriptions-item>
      <el-descriptions-item label="资产名称">{{ asset.name }}</el-descriptions-item>
      <el-descriptions-item label="规格型号">{{ asset.specification }}</el-descriptions-item>
      <el-descriptions-item label="资产类别">{{ asset.category_name }}</el-descriptions-item>
      <el-descriptions-item label="使用部门">{{ asset.department_name }}</el-descriptions-item>
      <el-descriptions-item label="使用人">{{ asset.user_name }}</el-descriptions-item>
      <el-descriptions-item label="供应商">{{ asset.supplier_name }}</el-descriptions-item>
      <el-descriptions-item label="存放地点">{{ asset.location_name }}</el-descriptions-item>
      <el-descriptions-item label="资产状态">
        <el-tag v-if="statusTag(asset.status)" :type="statusTag(asset.status)">{{ statusText(asset.status) }}</el-tag>
        <span v-else>{{ statusText(asset.status) }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="计量单位">{{ asset.unit }}</el-descriptions-item>
      <el-descriptions-item label="账存数">{{ asset.book_quantity }}</el-descriptions-item>
      <el-descriptions-item label="实存数">{{ asset.actual_quantity }}</el-descriptions-item>
      <el-descriptions-item label="购置日期">{{ asset.purchase_date }}</el-descriptions-item>
      <el-descriptions-item label="入账日期">{{ asset.book_date }}</el-descriptions-item>
      <el-descriptions-item label="原值">¥{{ asset.original_value }}</el-descriptions-item>
      <el-descriptions-item label="备注" :span="3">{{ asset.remark }}</el-descriptions-item>
    </el-descriptions>

    <div style="margin-top:30px" v-if="qrCode">
      <h3>资产二维码</h3>
      <div style="display: flex; gap:var(--spacing-lg); align-items: center">
        <img :src="qrCode" class="qrcode-img" />
        <div>
          <p>资产编码: {{ asset.asset_code }}</p>
          <p>扫码可查看资产详情</p>
          <el-button type="primary" @click="printQR">打印标签</el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '../api';

const route = useRoute();
const asset = ref({});
const qrCode = ref('');
const loading = ref(false);

const loadDetail = async () => {
  loading.value = true;
  try {
    // 支持两种入口：/assets/:id（列表跳转）与 /asset/:code（扫码跳转，先按编码换取资产记录）
    const { id, code } = route.params;
    const detail = code
      ? await api.get(`/assets/code/${encodeURIComponent(code)}`)
      : await api.get(`/assets/${id}`);
    asset.value = detail;
    if (detail?.id) {
      try {
        const qr = await api.get(`/assets/${detail.id}/qrcode`);
        qrCode.value = qr.qr_code;
      } catch {}
    }
  } finally {
    loading.value = false;
  }
};

const printQR = () => {
  const win = window.open('', '_blank');
  win.document.write(`<img src="${qrCode.value}" style="width:300px;height:300px"/>`);
  win.document.close();
  win.print();
};

const statusText = (s) => ({ in_use: '正常使用', idle: '闲置', repair: '维修中', scrapped: '已报废', transferred: '已调拨' }[s] || s);
const statusTag = (s) => ({ in_use: 'success', idle: 'info', repair: 'warning', scrapped: 'danger' }[s]);

onMounted(loadDetail);
</script>
