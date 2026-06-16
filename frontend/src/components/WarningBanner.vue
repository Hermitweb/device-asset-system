<template>
  <div class="warning-banner" v-if="!warningsDisabled && warnings.total > 0">
    <el-alert
      :title="`您有 ${warnings.total} 条预警待处理`"
      type="warning"
      show-icon
      @click="showDialog = true"
      style="cursor: pointer"
    >
      <template #default>
        <span class="warning-text">点击查看详情</span>
      </template>
    </el-alert>
    <el-dialog v-model="showDialog" title="资产预警通知" width="720px" @close="onDialogClose">
      <div class="warning-summary">
        <el-tag type="danger" size="large" class="mr-2">高: {{ highCount }}</el-tag>
        <el-tag type="warning" size="large" class="mr-2">中: {{ mediumCount }}</el-tag>
        <el-tag type="info" size="large">低: {{ lowCount }}</el-tag>
        <div class="close-toolbar">
          <el-button size="small" type="danger" @click="closeAll" :loading="closingAll">全部关闭</el-button>
        </div>
      </div>
      <el-table :data="warnings.list" v-loading="loading" stripe max-height="420">
        <el-table-column label="级别" width="80">
          <template #default="{ row }">
            <el-tag :type="getLevelType(row.level)" size="small">
              {{ getLevelText(row.level) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="120">
          <template #default="{ row }">
            <el-tag :type="getTypeColor(row.type)" effect="plain">
              {{ getTypeText(row.type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="asset_code" label="资产编码" width="140" />
        <el-table-column prop="asset_name" label="资产名称" width="150" show-overflow-tooltip />
        <el-table-column prop="message" label="预警信息" show-overflow-tooltip />
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="danger" link @click="closeOne(row)">关闭</el-button>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="showDialog = false">关闭</el-button>
        <el-button type="primary" @click="goToAssets">前往资产管理</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import axios from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';

const emit = defineEmits(['update']);
const router = useRouter();

const loading = ref(false);
const closingAll = ref(false);
const warnings = ref({ total: 0, list: [] });
const warningsDisabled = ref(false);
const showDialog = ref(false);
let timer = null;

const highCount = computed(() => warnings.value.list.filter(w => w.level === 'high').length);
const mediumCount = computed(() => warnings.value.list.filter(w => w.level === 'medium').length);
const lowCount = computed(() => warnings.value.list.filter(w => w.level === 'low').length);

const getLevelType = (level) => {
  const map = { high: 'danger', medium: 'warning', low: 'info' };
  return map[level] || 'info';
};

const getLevelText = (level) => {
  const map = { high: '高', medium: '中', low: '低' };
  return map[level] || level;
};

const getTypeColor = (type) => {
  const map = {
    depreciation: 'danger',
    repair: 'warning',
    scrap: 'warning',
    transfer: 'info',
    idle: 'info'
  };
  return map[type] || 'info';
};

const getTypeText = (type) => {
  const map = {
    depreciation: '折旧到期',
    repair: '维修待处理',
    scrap: '报废待审批',
    transfer: '调拨待审批',
    idle: '闲置资产'
  };
  return map[type] || type;
};

const fetchWarnings = async () => {
  loading.value = true;
  try {
    const token = localStorage.getItem('token');
    const res = await axios.get('/api/warnings/warnings', {
      headers: { Authorization: `Bearer ${token}` }
    });
    warnings.value = {
      total: res.data.total,
      list: res.data.warnings || []
    };
    warningsDisabled.value = !!res.data.disabled;
  } catch (e) {
    console.error('Fetch warnings error:', e.message);
  } finally {
    loading.value = false;
  }
};

const closeOne = async (row) => {
  try {
    const token = localStorage.getItem('token');
    await axios.post('/api/warnings/close', {
      warningKeys: [`${row.type}_${row.asset_id}`]
    }, { headers: { Authorization: `Bearer ${token}` } });
    ElMessage.success('已关闭该预警');
    fetchWarnings();
  } catch (e) {
    ElMessage.error('关闭失败');
  }
};

const closeAll = async () => {
  try {
    await ElMessageBox.confirm('确定要关闭当前所有预警？', '提示', { type: 'warning' });
    closingAll.value = true;
    const token = localStorage.getItem('token');
    await axios.post('/api/warnings/close-all', {}, {
      headers: { Authorization: `Bearer ${token}` }
    });
    ElMessage.success('已关闭全部预警');
    showDialog.value = false;
    fetchWarnings();
  } catch (e) {
    if (e !== 'cancel' && e !== false) {
      ElMessage.error('操作失败');
    }
  } finally {
    closingAll.value = false;
  }
};

const onDialogClose = () => {
  showDialog.value = false;
};

const goToAssets = () => {
  showDialog.value = false;
  router.push('/assets');
};

onMounted(() => {
  fetchWarnings();
  timer = setInterval(fetchWarnings, 60 * 1000);
});

onUnmounted(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.warning-banner {
  margin-bottom: 16px;
}

.warning-text {
  cursor: pointer;
}

.warning-summary {
  margin-bottom: 16px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.close-toolbar {
  margin-left: auto;
}

.mr-2 {
  margin-right: 8px;
}
</style>
