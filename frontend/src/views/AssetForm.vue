<template>
  <div class="card">
    <div class="page-header">
      <span class="page-title">{{ isEdit ? '编辑资产' : '新增资产' }}</span>
      <el-button @click="$router.back()">返回</el-button>
    </div>

    <el-form :model="form" :rules="rules" ref="formRef" label-width="120px" style="max-width: 900px">
      <el-row :gutter="20">
        <el-col :span="12">
          <el-form-item label="资产编码" prop="asset_code">
            <el-input v-model="form.asset_code" placeholder="留空自动生成" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="卡片编码" prop="card_code">
            <el-input v-model="form.card_code" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="资产名称" prop="name">
            <el-input v-model="form.name" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="规格型号">
            <el-input v-model="form.specification" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="资产类别">
            <el-select v-model="form.category_id" placeholder="请选择" style="width: 100%">
              <el-option v-for="c in categories" :key="c.id" :label="c.name" :value="c.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="使用部门">
            <el-select v-model="form.department_id" placeholder="请选择" style="width: 100%">
              <el-option v-for="d in departments" :key="d.id" :label="d.name" :value="d.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="使用人">
            <el-select v-model="form.user_id" placeholder="选择系统用户" clearable filterable style="width: 100%" @change="handleUserChange">
              <el-option v-for="u in users" :key="u.id" :label="u.real_name || u.username" :value="u.id" />
            </el-select>
            <el-input v-model="form.user_name" placeholder="或直接输入使用人姓名" clearable style="margin-top: 8px" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="供应商">
            <el-select v-model="form.supplier_id" placeholder="请选择" clearable style="width: 100%">
              <el-option v-for="s in suppliers" :key="s.id" :label="s.name" :value="s.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="存放地点">
            <el-select v-model="form.location_id" placeholder="请选择" clearable style="width: 100%">
              <el-option v-for="l in locations" :key="l.id" :label="l.name" :value="l.id" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="资产状态">
            <el-select v-model="form.status" style="width: 100%">
              <el-option label="正常使用" value="in_use" />
              <el-option label="闲置" value="idle" />
              <el-option label="维修中" value="repair" />
              <el-option label="已报废" value="scrapped" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="计量单位">
            <el-input v-model="form.unit" placeholder="如: 台/套/个" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="购置日期">
            <el-date-picker v-model="form.purchase_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="入账日期">
            <el-date-picker v-model="form.book_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="账存数">
            <el-input-number v-model="form.book_quantity" :min="0" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="实存数">
            <el-input-number v-model="form.actual_quantity" :min="0" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="原值">
            <el-input-number v-model="form.original_value" :min="0" :precision="2" :step="100" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="备注">
            <el-input v-model="form.remark" type="textarea" :rows="3" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item>
        <el-button type="primary" @click="handleSubmit" :loading="submitting">保存</el-button>
        <el-button @click="$router.back()">取消</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts"
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import api from '../api';

const route = useRoute();
const router = useRouter();
const formRef = ref(null);
const submitting = ref(false);

const isEdit = computed(() => !!route.params.id);

const defaultForm = () => ({
  asset_code: '', card_code: '', name: '', specification: '',
  category_id: null, department_id: null, user_id: null, user_name: '',
  supplier_id: null, location_id: null, purchase_date: '', book_date: '',
  status: 'in_use', unit: '台', book_quantity: 1, actual_quantity: 1,
  remark: '', original_value: 0, net_value: 0
});

const form = reactive(defaultForm());
const categories = ref([]);
const departments = ref([]);
const users = ref([]);
const suppliers = ref([]);
const locations = ref([]);

const rules = {
  name: [{ required: true, message: '请输入资产名称', trigger: 'blur' }]
};

const handleUserChange = (userId) => {
  if (userId) {
    const user = users.value.find(u => u.id === userId);
    if (user) {
      form.user_name = user.real_name || user.username || '';
    }
  } else {
    form.user_name = '';
  }
};

const loadDict = async () => {
  try {
    const [c, d, u, s, l] = await Promise.all([
      api.get('/master/categories'),
      api.get('/departments'),
      api.get('/master/users'),
      api.get('/master/suppliers'),
      api.get('/master/locations')
    ]);
    categories.value = c;
    departments.value = d;
    users.value = u;
    suppliers.value = s;
    locations.value = l;
  } catch {}
};

const loadDetail = async () => {
  if (!isEdit.value) return;
  try {
    const data = await api.get(`/assets/${route.params.id}`);
    Object.assign(form, defaultForm(), data);
  } catch {}
};

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate(async (valid) => {
    if (!valid) return;
    submitting.value = true;
    try {
      if (isEdit.value) {
        await api.put(`/assets/${route.params.id}`, form);
        ElMessage.success('更新成功');
      } else {
        const res = await api.post('/assets', form);
        ElMessage.success('创建成功');
        router.push(`/assets/${res.id}`);
      }
    } finally {
      submitting.value = false;
    }
  });
};

onMounted(() => { loadDict(); loadDetail(); });
</script>
