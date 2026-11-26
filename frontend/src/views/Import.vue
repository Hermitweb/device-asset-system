<template>
  <div>
    <div class="page-header">
      <span class="page-title">数据导入</span>
    </div>

    <el-row :gutter="20">
      <el-col :xs="24" :lg="16">
        <div class="card">
          <h3 class="card-title">Excel 数据导入</h3>
          <p style="color: #909399; margin-bottom: 20px">
            支持导入 Excel 格式的资产数据。请先下载模板，按照模板格式填写后上传。
          </p>

          <div class="import-guide">
            <div class="guide-heading">
              <el-icon :size="18"><InfoFilled /></el-icon>
              <strong>导入说明</strong>
            </div>
            <ul class="guide-list">
              <li>资产编码为必填项，且必须唯一</li>
              <li>类别、部门、存放地点需与系统已有数据匹配</li>
              <li>状态可选：正常使用、闲置、维修中、已报废</li>
              <li>日期格式：YYYY-MM-DD（如 2024-01-15）</li>
            </ul>
          </div>

          <div class="template-actions">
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
              <el-button type="primary" :loading="importing" @click="confirmImport">
                确认导入 ({{ validCount }} 条)
              </el-button>
            </div>
          </div>
        </div>
      </el-col>

      <el-col :xs="24" :lg="8">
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

    <el-dialog v-model="showFieldDialog" title="导入字段详细说明" width="var(--dialog-w-lg)">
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
      <template #footer>
        <el-button type="primary" @click="showFieldDialog = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { UploadFilled, Download, View, InfoFilled } from '@element-plus/icons-vue';
import { parseSheetRows } from '../utils/excel';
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

// 按「有错误的行数」统计：同一行可能同时报多个字段错误，
// 若按错误条目数相减会出现「共 1 条 / 格式错误 2 条 / 解析成功 -1 条」。
const invalidRowCount = computed(() => new Set(errors.value.map((e) => e.row)).size);
const validCount = computed(() => preview.value.length - invalidRowCount.value);
const invalidCount = computed(() => invalidRowCount.value);

// 导入记录持久化：此前只存在前端内存，刷新页面即显示「暂无导入记录」
const loadImportHistory = async () => {
  try {
    const res = await api.get('/data/import-history');
    importHistory.value = res?.list || [];
  } catch {
    importHistory.value = [];
  }
};
onMounted(loadImportHistory);

const downloadTemplate = () => {
  // 浏览器导航会自动携带 HttpOnly Cookie，无需在 URL 中拼接 token
  window.open('/api/data/template', '_blank');
};

const viewTemplateFields = () => {
  showFieldDialog.value = true;
};

const handleFileChange = async (file) => {
  if (!file.raw) return;
  try {
    const json = await parseSheetRows(await file.raw.arrayBuffer());
    if (json.length === 0) {
      ElMessage.warning('文件为空');
      return;
    }
    // 官方模板列名（资产类别/使用部门/资产状态/开始使用日期/地点…）与页面
    // 「导入字段说明」列名（类别/部门/状态/购置日期/存放地点…）是两套写法。
    // 这里补齐规范列名供前端校验使用，同时保留原列供后端解析，两种表头都能导入。
    const ALIASES: Record<string, string[]> = {
      '类别': ['资产类别', '类别'],
      '部门': ['使用部门', '部门'],
      '状态': ['资产状态', '状态'],
      '购置日期': ['开始使用日期', '购置日期'],
      '存放地点': ['地点', '存放地点'],
      '单位': ['计量单位', '单位'],
      '数量': ['账存数', '数量']
    };
    const rawColumns = Object.keys(json[0]);
    json.forEach((row: any) => {
      for (const [canonical, aliases] of Object.entries(ALIASES)) {
        if (row[canonical] !== undefined && row[canonical] !== '') continue;
        const hit = aliases.find((a) => row[a] !== undefined && row[a] !== '');
        if (hit) row[canonical] = row[hit];
      }
    });
    preview.value = json;
    columns.value = rawColumns;
    ElMessage.success(`解析成功，共 ${json.length} 条数据，${validCount.value} 条有效，${invalidCount.value} 条格式错误`);
  } catch (e) {
    ElMessage.error('文件解析失败，请确认是有效的 xlsx/xls 文件');
  }
};

const resetPreview = () => {
  preview.value = [];
  columns.value = [];
};

const confirmImport = async () => {
  if (validCount.value === 0) {
    ElMessage.warning('没有有效数据可导入，请检查文件格式或修正错误行');
    return;
  }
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
    // 从后端重新拉取持久化的导入记录，替换本地即时占位
    await loadImportHistory();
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
  margin:0 0 15px; 
  font-size: var(--font-size-lg); 
  color: var(--text-primary); 
}

.import-guide {
  background: var(--bg-color-base);
  border-radius: var(--radius-md);
  padding: var(--spacing-md) var(--spacing-lg);
  margin-bottom: var(--spacing-lg);
}
.guide-heading {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  font-size: var(--font-size-base);
  color: var(--text-primary);
}
.guide-heading .el-icon {
  color: var(--primary-color);
}
.guide-list {
  list-style: none;
  margin: var(--spacing-sm) 0 0;
  padding: 0;
  color: var(--text-regular);
  font-size: var(--font-size-sm);
}
.guide-list li {
  position: relative;
  padding-left: var(--spacing-lg);
  line-height: var(--line-height-base);
  margin-bottom: var(--spacing-xs);
}
.guide-list li::before {
  content: '';
  position: absolute;
  left: 4px;
  top: 9px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--text-placeholder);
}
.template-actions {
  display: flex;
  gap: var(--spacing-md);
  margin-bottom: var(--spacing-lg);
}

.import-options {
  padding:var(--spacing-1_5);
  background: var(--bg-color-base);
  border-radius: 4px;
  margin-bottom:var(--spacing-lg);
}

.preview-info {
  display: flex;
  gap:var(--spacing-1_5);
  margin-top:var(--spacing-lg);
}

.errors-list {
  margin-top:var(--spacing-md);
}

.error-item {
  display: flex;
  align-items: center;
  gap:var(--spacing-sm);
  padding:var(--spacing-xs) 0 0;
  font-size: var(--font-size-sm);
}

.history-list {
  max-height: 300px;
  overflow-y: auto;
}

.history-item {
  padding:var(--spacing-1_25) 0;
  border-bottom: 1px solid var(--border-color-lighter);
}

.history-item:last-child {
  border-bottom: none;
}

.history-info {
  display: flex;
  align-items: center;
  gap:var(--spacing-sm);
  margin-bottom:var(--spacing-lg);
}

.history-count {
  font-weight: 500;
  color: var(--text-primary);
}

.history-time {
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
}
</style>