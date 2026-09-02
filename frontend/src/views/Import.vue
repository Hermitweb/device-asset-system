<template>
  <div>
    <div class="page-header">
      <span class="page-title">数据导入</span>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <div class="card">
          <h3 class="card-title">Excel 数据导入</h3>
          <p style="color: #909399; margin-bottom: 20px">
            支持导入 Excel 格式的资产数据。请先下载模板，按照模板格式填写后上传。
          </p>

          <el-alert type="info" :closable="false" show-icon style="margin-bottom: 20px">
            <template #title>
              <strong>导入说明：</strong>
            </template>
            <ul style="margin: 10px 0 0; padding-left: 20px; color: #606266">
              <li>资产编码为必填项，且必须唯一</li>
              <li>类别、部门、存放地点需与系统已有数据匹配</li>
              <li>状态可选：正常使用、闲置、维修中、已报废</li>
              <li>日期格式：YYYY-MM-DD（如 2024-01-15）</li>
            </ul>
          </el-alert>

          <div style="margin-bottom: 20px" class="template-actions">
            <el-button type="primary" @click="downloadTemplate"><el-icon><Download /></el-icon> 下载导入模板</el-button>
            <el-button @click="viewTemplateFields"><el-icon><View /></el-icon> 查看字段说明</el-button>
          </div>

          <el-upload
            drag
            :auto-upload="false"
            :on-change="handleFileChange"
            :show-file-list="false"
            accept=".xlsx,.xls"
          >
            <el-icon class="el-icon--upload"><upload-filled /></el-icon>
            <div class="el-upload__text">将 Excel 文件拖到此处，或<em>点击上传</em></div>
            <template #tip>
              <div class="el-upload__tip" style="color: #909399">只能上传 xlsx/xls 文件，建议单次导入不超过 1000 条</div>
            </template>
          </el-upload>

          <div style="margin-top: 20px" v-if="preview.length">
            <div class="import-options">
              <span><strong>导入模式：</strong></span>
              <el-radio-group v-model="importMode">
                <el-radio value="insert">新增（跳过已存在的资产编码）</el-radio>
                <el-radio value="update">增量更新（已存在的资产编码按行更新）</el-radio>
                <el-radio value="overwrite">覆盖（已存在的资产编码先删除再重新导入）</el-radio>
              </el-radio-group>
            </div>

            <h3 style="margin-top: 16px">数据预览 (前 10 条)</h3>
            <el-table :data="preview.slice(0, 10)" stripe border style="max-height: 300px">
              <el-table-column
                v-for="key in columns"
                :key="key"
                :prop="key"
                :label="key"
                show-overflow-tooltip
                min-width="100"
              />
            </el-table>
            <div class="preview-info">
              <el-tag type="success">解析成功：{{ validCount }} 条</el-tag>
              <el-tag v-if="invalidCount > 0" type="danger">格式错误：{{ invalidCount }} 条</el-tag>
              <el-tag type="info">共 {{ preview.length }} 条</el-tag>
            </div>
            
            <div v-if="errors.length > 0" class="errors-list">
              <el-collapse>
                <el-collapse-item title="查看错误详情">
                  <div v-for="(error, index) in errors.slice(0, 50)" :key="index" class="error-item">
                    <el-tag type="danger" size="small">第 {{ error.row }} 行</el-tag>
                    <span>{{ error.message }}</span>
                  </div>
                  <p v-if="errors.length > 50" style="color: #909399">... 还有 {{ errors.length - 50 }} 条错误</p>
                </el-collapse-item>
              </el-collapse>
            </div>

            <div style="margin-top: 15px; text-align: right">
              <el-button @click="resetPreview">取消</el-button>
              <el-button type="primary" :loading="importing" @click="confirmImport" :disabled="validCount === 0">
                确认导入 ({{ validCount }} 条)
              </el-button>
            </div>
          </div>
        </div>
      </el-col>

      <el-col :span="8">
        <div class="card">
          <h3 class="card-title">最近导入记录</h3>
          <el-empty v-if="importHistory.length === 0" description="暂无导入记录" />
          <div v-else class="history-list">
            <div v-for="record in importHistory" :key="record.id" class="history-item">
              <div class="history-info">
                <el-tag :type="record.status === 'success' ? 'success' : 'danger'" size="small">
                  {{ record.status === 'success' ? '成功' : '失败' }}
                </el-tag>
                <span class="history-count">导入 {{ record.count }} 条</span>
              </div>
              <div class="history-time">{{ record.time }}</div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-top: 20px">
          <h3 class="card-title">导入字段说明</h3>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="资产编码">必填，唯一标识</el-descriptions-item>
            <el-descriptions-item label="卡片编码">选填，资产标签编码</el-descriptions-item>
            <el-descriptions-item label="资产名称">必填</el-descriptions-item>
            <el-descriptions-item label="规格型号">选填</el-descriptions-item>
            <el-descriptions-item label="类别">必填，需与系统匹配</el-descriptions-item>
            <el-descriptions-item label="部门">必填，需与系统匹配</el-descriptions-item>
            <el-descriptions-item label="使用人">选填</el-descriptions-item>
            <el-descriptions-item label="存放地点">选填</el-descriptions-item>
            <el-descriptions-item label="状态">必填</el-descriptions-item>
            <el-descriptions-item label="购置日期">格式: YYYY-MM-DD</el-descriptions-item>
            <el-descriptions-item label="原值">数字，单位: 元</el-descriptions-item>
            <el-descriptions-item label="数量">整数，默认 1</el-descriptions-item>
          </el-descriptions>
        </div>
      </el-col>
    </el-row>

    <el-dialog v-model="showFieldDialog" title="导入字段详细说明" width="700px">
      <el-table :data="fieldDescriptions" stripe>
        <el-table-column prop="field" label="字段名" width="150" />
        <el-table-column prop="required" label="必填" width="80">
          <template #default="{ row }">
            <el-tag :type="row.required ? 'danger' : 'info'" size="small">{{ row.required ? '是' : '否' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="description" label="说明" show-overflow-tooltip />
        <el-table-column prop="example" label="示例" width="150" />
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { ElMessage } from 'element-plus';
import { UploadFilled, Download, View } from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import api from '../api';

const preview = ref([]);
const columns = ref([]);
const importing = ref(false);
const importMode = ref('insert');
const showFieldDialog = ref(false);
const importHistory = ref([]);

const fieldDescriptions = [
  { field: '资产编码', required: true, description: '唯一标识，不能重复', example: 'ZC-2024-001' },
  { field: '卡片编码', required: false, description: '资产标签上的编码', example: 'K001' },
  { field: '资产名称', required: true, description: '资产的名称', example: '戴尔笔记本电脑' },
  { field: '规格型号', required: false, description: '资产的规格和型号', example: 'Latitude 5420' },
  { field: '类别', required: true, description: '资产类别，需与系统匹配', example: '电子设备' },
  { field: '部门', required: true, description: '使用部门，需与系统匹配', example: '信息技术部' },
  { field: '使用人', required: false, description: '资产使用人', example: '张三' },
  { field: '存放地点', required: false, description: '资产存放位置', example: '机房A区' },
  { field: '状态', required: true, description: '正常使用/闲置/维修中/已报废', example: '正常使用' },
  { field: '单位', required: false, description: '计量单位', example: '台' },
  { field: '数量', required: false, description: '整数，默认1', example: '1' },
  { field: '购置日期', required: false, description: 'YYYY-MM-DD格式', example: '2024-01-15' },
  { field: '原值', required: false, description: '数字，单位元', example: '8000.00' },
  { field: '备注', required: false, description: '备注信息', example: '用于开发工作' }
];

const errors = computed(() => {
  const list = [];
  preview.value.forEach((row, index) => {
    if (!row['资产编码'] || !String(row['资产编码']).trim()) {
      list.push({ row: index + 2, message: '资产编码不能为空' });
    }
    if (!row['资产名称'] || !String(row['资产名称']).trim()) {
      list.push({ row: index + 2, message: '资产名称不能为空' });
    }
    if (!row['类别'] || !String(row['类别']).trim()) {
      list.push({ row: index + 2, message: '类别不能为空' });
    }
    if (!row['部门'] || !String(row['部门']).trim()) {
      list.push({ row: index + 2, message: '部门不能为空' });
    }
    if (row['状态'] && !['正常使用', '闲置', '维修中', '已报废'].includes(String(row['状态']))) {
      list.push({ row: index + 2, message: '状态值无效' });
    }
  });
  return list;
});

const validCount = computed(() => preview.value.length - errors.value.length);
const invalidCount = computed(() => errors.value.length);

const downloadTemplate = () => {
  // 浏览器导航会自动携带 HttpOnly Cookie，无需在 URL 中拼接 token
  window.open('/api/data/template', '_blank');
};

const viewTemplateFields = () => {
  showFieldDialog.value = true;
};

const handleFileChange = (file) => {
  if (!file.raw) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const data = new Uint8Array(e.target.result);
    const wb = XLSX.read(data, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const json = XLSX.utils.sheet_to_json(ws, { defval: '' });
    if (json.length === 0) {
      ElMessage.warning('文件为空');
      return;
    }
    preview.value = json;
    columns.value = Object.keys(json[0]);
    ElMessage.success(`解析成功，共 ${json.length} 条数据，${validCount.value} 条有效，${invalidCount.value} 条格式错误`);
  };
  reader.readAsArrayBuffer(file.raw);
};

const resetPreview = () => {
  preview.value = [];
  columns.value = [];
};

const confirmImport = async () => {
  if (validCount.value === 0) return;
  importing.value = true;

  try {
    const validData = preview.value.filter((_, index) => {
      const rowErrors = errors.value.filter(e => e.row === index + 2);
      return rowErrors.length === 0;
    });

    const res = await api.post('/data/import', { 
      data: validData, 
      mode: importMode.value 
    });
    
    const inserted = res.imported || 0;
    const updated = res.updated || 0;
    const skippedCount = res.skipped || 0;

    importHistory.value.unshift({
      id: Date.now(),
      status: 'success',
      count: inserted + updated,
      time: new Date().toLocaleString('zh-CN')
    });

    ElMessage.success(
      `导入成功：新增 ${inserted} 条，更新 ${updated} 条，跳过 ${skippedCount} 条`
    );
    resetPreview();
  } catch (e) {
    importHistory.value.unshift({
      id: Date.now(),
      status: 'fail',
      count: 0,
      time: new Date().toLocaleString('zh-CN')
    });
    ElMessage.error('导入失败：' + (e.message || '未知错误'));
  } finally {
    importing.value = false;
  }
};
</script>

<style scoped>
.card-title { 
  margin: 0 0 15px; 
  font-size: 16px; 
  color: #303133; 
}

.template-actions {
  display: flex;
  gap: 12px;
}

.import-options {
  padding: 12px;
  background: #f5f7fa;
  border-radius: 4px;
  margin-bottom: 16px;
}

.preview-info {
  display: flex;
  gap: 12px;
  margin-top: 12px;
}

.errors-list {
  margin-top: 12px;
}

.error-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-size: 13px;
}

.history-list {
  max-height: 300px;
  overflow-y: auto;
}

.history-item {
  padding: 10px 0;
  border-bottom: 1px solid #ebeef5;
}

.history-item:last-child {
  border-bottom: none;
}

.history-info {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.history-count {
  font-weight: 500;
  color: #303133;
}

.history-time {
  font-size: 12px;
  color: #909399;
}
</style>