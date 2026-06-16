<template>
  <div>
    <div class="page-header">
      <span class="page-title">系统设置</span>
    </div>

    <el-row :gutter="20">
      <el-col :span="14">
        <div class="card">
          <el-tabs v-model="activeTab">
            <el-tab-pane label="个人资料" name="profile">
              <el-form ref="profileFormRef" :model="profileForm" :rules="profileRules" label-width="100px" style="max-width: 500px">
                <el-form-item label="用户名">
                  <el-input v-model="profileForm.username" disabled />
                </el-form-item>
                <el-form-item label="姓名" prop="real_name">
                  <el-input v-model="profileForm.real_name" placeholder="请输入真实姓名" :disabled="!isAdmin" />
                </el-form-item>
                <el-form-item label="角色">
                  <el-tag :type="profileForm.role === 'admin' ? 'danger' : 'primary'">{{ roleText(profileForm.role) }}</el-tag>
                </el-form-item>
                <el-form-item label="创建时间">
                  <el-input v-model="profileForm.created_at" disabled />
                </el-form-item>
                <el-form-item>
                  <el-button type="primary" @click="saveProfile" :disabled="!isAdmin">保存修改</el-button>
                  <span v-if="!isAdmin" class="no-permission">仅管理员可修改</span>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <el-tab-pane label="修改密码" name="password">
              <el-form ref="pwdFormRef" :model="pwdForm" :rules="pwdRules" label-width="120px" style="max-width: 500px">
                <el-form-item label="原密码" prop="old_password">
                  <el-input v-model="pwdForm.old_password" type="password" show-password placeholder="请输入原密码" />
                </el-form-item>
                <el-form-item label="新密码" prop="new_password">
                  <el-input v-model="pwdForm.new_password" type="password" show-password placeholder="至少 6 位字符" />
                </el-form-item>
                <el-form-item label="确认新密码" prop="confirm_password">
                  <el-input v-model="pwdForm.confirm_password" type="password" show-password placeholder="再次输入新密码" />
                </el-form-item>
                <el-form-item>
                  <el-button type="primary" @click="changePassword">修改密码</el-button>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <el-tab-pane v-if="isAdmin" label="系统配置" name="system">
              <el-form :model="systemForm" label-width="100px" style="max-width: 500px">
                <el-form-item label="系统名称">
                  <el-input v-model="systemForm.system_name" placeholder="请输入系统名称" maxlength="30" show-word-limit />
                </el-form-item>
                <el-form-item label="系统Logo">
                  <div class="logo-upload">
                    <el-upload
                      :show-file-list="false"
                      :before-upload="beforeLogoUpload"
                      :http-request="handleLogoUpload"
                      accept="image/png,image/jpeg,image/gif,image/svg+xml"
                    >
                      <div v-if="systemForm.system_logo" class="logo-preview">
                        <img :src="logoUrl(systemForm.system_logo)" alt="logo" />
                        <div class="logo-mask">点击更换</div>
                      </div>
                      <el-icon v-else class="logo-uploader-icon"><Plus /></el-icon>
                    </el-upload>
                    <div class="logo-tips">支持 png/jpg/jpeg/gif/svg 格式，建议尺寸 200x200，大小不超过 2MB</div>
                    <el-button v-if="systemForm.system_logo" type="danger" link @click="removeLogo">移除Logo</el-button>
                  </div>
                </el-form-item>
                <el-form-item>
                  <el-button type="primary" @click="saveSystemConfig">保存配置</el-button>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <el-tab-pane v-if="isAdmin" label="预警设置" name="warning">
              <el-form :model="systemForm" label-width="140px" style="max-width: 600px">
                <el-divider content-position="left">预警通知</el-divider>
                <el-form-item label="启用预警通知">
                  <el-switch
                    v-model="systemForm.warnings_enabled"
                    active-text="开启"
                    inactive-text="关闭"
                  />
                  <span class="db-tips" style="margin-left: 12px">关闭后系统将不再生成和展示资产预警通知</span>
                </el-form-item>
                <el-form-item label="立即关闭当前预警">
                  <el-button type="danger" @click="closeAllWarnings" :loading="closingWarnings">关闭所有预警</el-button>
                  <span class="db-tips" style="margin-left: 12px">将当前所有预警标记为已关闭</span>
                </el-form-item>
                <el-form-item>
                  <el-button type="primary" @click="saveSystemConfig">保存预警设置</el-button>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <el-tab-pane v-if="isAdmin" label="数据库连接" name="database">
              <el-form label-width="140px" style="max-width: 680px">
                <el-divider content-position="left">当前连接信息</el-divider>
                <el-form-item label="数据库类型">
                  <el-tag :type="dbInfo?.type === 'mysql' ? 'warning' : dbInfo?.type === 'mssql' ? 'danger' : dbInfo?.type === 'access' ? 'info' : 'success'" effect="dark">
                    {{ dbTypeLabel }}
                  </el-tag>
                </el-form-item>
                <el-form-item label="连接状态">
                  <el-tag :type="dbInfo?.connected ? 'success' : 'danger'">
                    {{ dbInfo?.connected ? '已连接' : '已断开' }}
                  </el-tag>
                </el-form-item>
                <el-form-item label="连接地址">
                  <span class="mono">{{ dbInfo?.database_path }}</span>
                </el-form-item>
                <el-form-item label="数据表数">
                  <span>{{ dbInfo?.tables_count }} 张表</span>
                </el-form-item>
                <el-form-item v-if="dbInfo?.tables?.length" label="数据表列表">
                  <div class="table-list">
                    <el-tag v-for="t in dbInfo.tables" :key="t" size="small" style="margin: 2px">{{ t }}</el-tag>
                  </div>
                </el-form-item>
                <el-form-item label="服务器时间">
                  <span>{{ dbInfo?.server_time }}</span>
                </el-form-item>

                <el-divider content-position="left">切换数据库类型</el-divider>
                <el-form-item label="选择数据库">
                  <el-radio-group v-model="dbCfg.type" @change="onDbTypeChange">
                    <el-radio-button value="sqlite">SQLite (本地文件)</el-radio-button>
                    <el-radio-button value="mysql">MySQL</el-radio-button>
                    <el-radio-button value="mssql">SQL Server</el-radio-button>
                    <el-radio-button value="access">Access</el-radio-button>
                  </el-radio-group>
                </el-form-item>

                <template v-if="dbCfg.type === 'sqlite'">
                  <el-form-item label="数据库文件">
                    <el-input v-model="dbCfg.sqlite.filename" placeholder="如: asset.db" style="width: 280px" />
                    <span class="suffix">.db</span>
                  </el-form-item>
                </template>

                <template v-if="dbCfg.type === 'mysql'">
                  <el-form-item label="主机地址">
                    <el-input v-model="dbCfg.mysql.host" placeholder="localhost" style="width: 280px" />
                  </el-form-item>
                  <el-form-item label="端口">
                    <el-input-number v-model="dbCfg.mysql.port" :min="1" :max="65535" />
                  </el-form-item>
                  <el-form-item label="用户名">
                    <el-input v-model="dbCfg.mysql.user" placeholder="root" style="width: 280px" />
                  </el-form-item>
                  <el-form-item label="密码">
                    <el-input v-model="dbCfg.mysql.password" type="password" show-password placeholder="数据库密码" style="width: 280px" />
                  </el-form-item>
                  <el-form-item label="数据库名">
                    <el-input v-model="dbCfg.mysql.database" placeholder="asset_system" style="width: 280px" />
                  </el-form-item>
                </template>

                <template v-if="dbCfg.type === 'mssql'">
                  <el-form-item label="服务器地址">
                    <el-input v-model="dbCfg.mssql.server" placeholder="localhost" style="width: 280px" />
                  </el-form-item>
                  <el-form-item label="端口">
                    <el-input-number v-model="dbCfg.mssql.port" :min="1" :max="65535" />
                  </el-form-item>
                  <el-form-item label="用户名">
                    <el-input v-model="dbCfg.mssql.user" placeholder="sa" style="width: 280px" />
                  </el-form-item>
                  <el-form-item label="密码">
                    <el-input v-model="dbCfg.mssql.password" type="password" show-password placeholder="数据库密码" style="width: 280px" />
                  </el-form-item>
                  <el-form-item label="数据库名">
                    <el-input v-model="dbCfg.mssql.database" placeholder="asset_system" style="width: 280px" />
                  </el-form-item>
                  <el-form-item label="加密">
                    <el-switch v-model="dbCfg.mssql.options.encrypt" />
                    <span class="db-tips" style="margin-left: 8px">SQL Server 本地开发建议关闭</span>
                  </el-form-item>
                </template>

                <template v-if="dbCfg.type === 'access'">
                  <el-form-item label="数据库文件">
                    <el-input v-model="dbCfg.access.filename" placeholder="如: data.accdb 或绝对路径" style="width: 380px" />
                  </el-form-item>
                  <el-form-item label="数据库密码">
                    <el-input v-model="dbCfg.access.password" type="password" show-password placeholder="如数据库加密，请填写密码" style="width: 280px" />
                    <span class="db-tips" style="margin-left: 8px">可选</span>
                  </el-form-item>
                  <el-form-item>
                    <el-alert
                      title="Access 数据库为只读模式"
                      type="info"
                      :closable="false"
                      show-icon
                    >
                      <p>Access 数据库仅支持读取操作，不支持新增、修改、删除。</p>
                      <p>如需写入，请将 Access 数据导入到 SQLite 或其他支持写入的数据库中。</p>
                    </el-alert>
                  </el-form-item>
                  <el-divider content-position="left">导入 Access 数据到 SQLite</el-divider>
                  <el-form-item label="目标 SQLite">
                    <el-input v-model="importTargetName" placeholder="导入到的 SQLite 文件名" style="width: 280px" />
                    <span class="suffix">.db</span>
                  </el-form-item>
                  <el-form-item>
                    <el-button type="warning" @click="importAccessData" :loading="importingData">
                      一键导入到 SQLite
                    </el-button>
                    <span class="db-tips" style="margin-left: 8px">将 Access 中所有表和数据导入到指定的 SQLite 文件</span>
                  </el-form-item>
                  <div v-if="importResult" class="test-result">
                    <el-alert
                      :title="importResult.success ? '导入成功' : '导入失败'"
                      :type="importResult.success ? 'success' : 'error'"
                      :description="importResult.message"
                      show-icon
                      :closable="false"
                    >
                      <div v-if="importResult.details" style="margin-top: 10px">
                        <div v-for="d in importResult.details" :key="d.name" class="import-detail">
                          <span>{{ d.name }}</span>
                          <el-tag :type="d.status === 'imported' ? 'success' : 'info'" size="small" style="margin-left: 8px">
                            {{ d.status }} ({{ d.rows }} 行)
                          </el-tag>
                        </div>
                      </div>
                    </el-alert>
                  </div>
                </template>

                <el-form-item>
                  <el-button type="primary" @click="testDbConnection" :loading="testing">测试连接</el-button>
                  <el-button type="success" @click="applyDbConfig" :loading="applying" style="margin-left: 10px">
                    应用并切换
                  </el-button>
                  <el-button @click="loadDbConfig">重新加载配置</el-button>
                </el-form-item>
                <div v-if="testResult" class="test-result">
                  <el-alert
                    :title="testResult.success ? '连接成功' : '连接失败'"
                    :type="testResult.success ? 'success' : 'error'"
                    :description="testResult.message"
                    show-icon
                    :closable="false"
                  />
                </div>

                <el-divider content-position="left">数据库结构管理</el-divider>
                <el-form-item>
                  <el-button type="warning" @click="repairDatabase" :loading="repairingDb">
                    修复数据库结构
                  </el-button>
                  <el-button type="success" @click="initDbSchema" :loading="initializingDb" style="margin-left: 10px">
                    初始化表结构
                  </el-button>
                </el-form-item>
                <div class="db-tips">
                  <p><b>修复数据库结构</b>：安全补全缺失的表和字段，不会删除已有数据。</p>
                  <p><b>初始化表结构</b>：创建所有必需的表结构并写入默认数据（管理员账号、部门、类别等）。如果表已存在不会删除，已存在的默认数据也不会重复插入。</p>
                </div>

                <el-divider content-position="left">刷新</el-divider>
                <el-form-item>
                  <el-button @click="refreshAll">刷新所有信息</el-button>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <el-tab-pane v-if="isAdmin" label="管理员" name="admin">
              <el-form :model="adminForm" label-width="120px" style="max-width: 500px">
                <el-divider content-position="left">重置用户密码</el-divider>
                <el-form-item label="用户 ID">
                  <el-input-number v-model="adminForm.user_id" :min="1" />
                </el-form-item>
                <el-form-item label="新密码">
                  <el-input v-model="adminForm.new_password" type="password" show-password placeholder="至少 6 位字符" />
                </el-form-item>
                <el-form-item>
                  <el-button type="warning" @click="resetPassword">重置密码</el-button>
                </el-form-item>
              </el-form>
            </el-tab-pane>
          </el-tabs>
        </div>
      </el-col>

      <el-col :span="10">
        <div class="card">
          <div class="section-title">系统信息</div>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="系统名称">{{ systemInfo?.system_name }}</el-descriptions-item>
            <el-descriptions-item label="系统版本">{{ systemInfo?.version }}</el-descriptions-item>
            <el-descriptions-item label="数据库">{{ systemInfo?.database }}</el-descriptions-item>
            <el-descriptions-item label="服务器时间">{{ systemInfo?.server_time }}</el-descriptions-item>
          </el-descriptions>

          <div class="section-title" style="margin-top: 20px">资产统计</div>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="资产总数">{{ systemInfo?.counts?.assets }}</el-descriptions-item>
            <el-descriptions-item label="正常使用">
              <el-tag type="success">{{ systemInfo?.counts?.assets_in_use }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="闲置">
              <el-tag type="info">{{ systemInfo?.counts?.assets_idle }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="维修中">
              <el-tag type="warning">{{ systemInfo?.counts?.assets_repair }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="已报废">
              <el-tag type="danger">{{ systemInfo?.counts?.assets_scrapped }}</el-tag>
            </el-descriptions-item>
          </el-descriptions>

          <div class="section-title" style="margin-top: 20px">数据统计</div>
          <el-descriptions :column="1" border size="small">
            <el-descriptions-item label="用户数">{{ systemInfo?.counts?.users }}</el-descriptions-item>
            <el-descriptions-item label="资产类别">{{ systemInfo?.counts?.categories }}</el-descriptions-item>
            <el-descriptions-item label="部门">{{ systemInfo?.counts?.departments }}</el-descriptions-item>
            <el-descriptions-item label="供应商">{{ systemInfo?.counts?.suppliers }}</el-descriptions-item>
            <el-descriptions-item label="存放地点">{{ systemInfo?.counts?.locations }}</el-descriptions-item>
            <el-descriptions-item label="操作日志">{{ systemInfo?.counts?.logs }}</el-descriptions-item>
          </el-descriptions>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus } from '@element-plus/icons-vue';
import api from '../api';

const activeTab = ref('profile');
const profileFormRef = ref();
const pwdFormRef = ref();
const systemInfo = ref(null);
const dbInfo = ref(null);
const testResult = ref(null);
const testing = ref(false);
const applying = ref(false);
const repairingDb = ref(false);
const initializingDb = ref(false);

const user = computed(() => {
  try { return JSON.parse(localStorage.getItem('user') || 'null'); }
  catch { return null; }
});
const isAdmin = computed(() => user.value?.role === 'admin');

const dbTypeLabel = computed(() => {
  const t = dbInfo.value?.type;
  if (t === 'mysql') return 'MySQL';
  if (t === 'mssql') return 'SQL Server';
  if (t === 'access') return 'Access (只读)';
  return 'SQLite';
});

const dbCfg = reactive({
  type: 'sqlite',
  sqlite: { filename: 'asset.db' },
  mysql: { host: 'localhost', port: 3306, user: 'root', password: '', database: 'asset_system' },
  mssql: { server: 'localhost', port: 1433, user: 'sa', password: '', database: 'asset_system', options: { encrypt: false } },
  access: { filename: '', password: '' }
});

const profileForm = reactive({
  username: '',
  real_name: '',
  role: '',
  created_at: ''
});

const profileRules = {
  real_name: [{ required: true, message: '请输入真实姓名', trigger: 'blur' }]
};

const pwdForm = reactive({
  old_password: '',
  new_password: '',
  confirm_password: ''
});

const pwdRules = {
  old_password: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  new_password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码长度不能少于 6 位', trigger: 'blur' }
  ],
  confirm_password: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (rule, value, callback) => {
        if (value !== pwdForm.new_password) callback(new Error('两次输入的密码不一致'));
        else callback();
      },
      trigger: 'blur'
    }
  ]
};

const systemForm = reactive({
  system_name: '',
  system_logo: '',
  warnings_enabled: true
});

const adminForm = reactive({
  user_id: null,
  new_password: ''
});

const importTargetName = ref('imported_data');
const importingData = ref(false);
const importResult = ref(null);

const roleText = (role) => ({ admin: '管理员', user: '普通用户' }[role] || role);

const logoUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return path;
};

const loadData = async () => {
  try {
    const data = await api.get('/settings/profile');
    Object.assign(profileForm, data);
  } catch (e) { console.error(e); }
  try {
    systemInfo.value = await api.get('/settings/system-info');
  } catch (e) { console.error(e); }
  try {
    const cfg = await api.get('/settings/config');
    systemForm.system_name = cfg.system_name;
    systemForm.system_logo = cfg.system_logo;
    systemForm.warnings_enabled = cfg.warnings_enabled !== false && cfg.warnings_enabled !== 'false';
  } catch (e) { console.error(e); }
  if (isAdmin.value) {
    await Promise.all([loadDbInfo(), loadDbConfig()]);
  }
};

const loadDbInfo = async () => {
  try {
    dbInfo.value = await api.get('/settings/db-info');
  } catch (e) { console.error(e); }
};

const loadDbConfig = async () => {
  try {
    const cfg = await api.get('/settings/db-config');
    Object.assign(dbCfg, cfg);
  } catch (e) { console.error(e); }
};

const refreshAll = async () => {
  await Promise.all([loadDbInfo(), loadDbConfig(), loadSystemInfoOnly()]);
  ElMessage.success('已刷新');
};

const loadSystemInfoOnly = async () => {
  try {
    systemInfo.value = await api.get('/settings/system-info');
  } catch (e) { console.error(e); }
};

const onDbTypeChange = () => {
  testResult.value = null;
};

const testDbConnection = async () => {
  testing.value = true;
  testResult.value = null;
  try {
    const result = await api.post('/settings/db-config/test', {
      type: dbCfg.type,
      sqlite: dbCfg.sqlite,
      mysql: dbCfg.mysql,
      mssql: dbCfg.mssql,
      access: dbCfg.access
    });
    testResult.value = result;
    if (result.success) ElMessage.success(result.message);
    else ElMessage.error(result.message);
  } catch (e) {
    testResult.value = { success: false, message: e?.response?.data?.error || '测试请求失败' };
  } finally {
    testing.value = false;
  }
};

const applyDbConfig = async () => {
  applying.value = true;
  try {
    const label = dbCfg.type === 'mysql' ? 'MySQL' : dbCfg.type === 'mssql' ? 'SQL Server' : dbCfg.type === 'access' ? 'Access' : 'SQLite';
    await ElMessageBox.confirm(
      `确定要切换到 ${label} 数据库吗？${dbCfg.type === 'access' ? 'Access 为只读模式，仅支持读取操作。' : ''}`,
      '切换数据库',
      { type: 'warning' }
    );
    const res = await api.post('/settings/db-config/apply', {
      type: dbCfg.type,
      sqlite: dbCfg.sqlite,
      mysql: dbCfg.mysql,
      mssql: dbCfg.mssql,
      access: dbCfg.access
    });
    ElMessage.success(res.message || '切换成功');
    await refreshAll();
  } catch (e) {
    if (e !== 'cancel' && e !== false) {
      const msg = e?.response?.data?.error;
      if (msg) ElMessage.error(msg);
      else console.error(e);
    }
  } finally {
    applying.value = false;
  }
};

const importAccessData = async () => {
  if (!dbCfg.access.filename) {
    ElMessage.warning('请先填写 Access 数据库文件名');
    return;
  }
  if (!importTargetName.value.trim()) {
    ElMessage.warning('请填写目标 SQLite 文件名');
    return;
  }
  importingData.value = true;
  importResult.value = null;
  try {
    const res = await api.post('/settings/access-import', {
      access_file: dbCfg.access.filename,
      target_sqlite: importTargetName.value
    });
    importResult.value = res;
    ElMessage.success(res.message || '导入完成');
  } catch (e) {
    importResult.value = { success: false, message: e?.response?.data?.error || '导入失败' };
  } finally {
    importingData.value = false;
  }
};

const repairDatabase = async () => {
  try {
    await ElMessageBox.confirm(
      '确定要修复当前数据库结构吗？将检查并补全缺失的表和字段，不会删除已有数据。',
      '修复数据库',
      { type: 'warning' }
    );
    repairingDb.value = true;
    const res = await api.post('/settings/db-repair');
    ElMessage.success(res.message || '修复完成');
    await refreshAll();
  } catch (e) {
    if (e !== 'cancel' && e !== false) {
      const msg = e?.response?.data?.error;
      if (msg) ElMessage.error(msg);
      else console.error(e);
    }
  } finally {
    repairingDb.value = false;
  }
};

const initDbSchema = async () => {
  try {
    await ElMessageBox.confirm(
      '确定要初始化数据库表结构吗？将创建所有必需的表结构并写入默认数据。',
      '初始化数据库',
      { type: 'warning' }
    );
    initializingDb.value = true;
    const res = await api.post('/settings/db-init-schema');
    ElMessage.success(res.message || '初始化完成');
    await refreshAll();
  } catch (e) {
    if (e !== 'cancel' && e !== false) {
      const msg = e?.response?.data?.error;
      if (msg) ElMessage.error(msg);
      else console.error(e);
    }
  } finally {
    initializingDb.value = false;
  }
};

const saveProfile = async () => {
  if (!isAdmin.value) {
    ElMessage.warning('仅管理员可修改');
    return;
  }
  try {
    await profileFormRef.value.validate();
    await api.put('/settings/profile', { real_name: profileForm.real_name });
    ElMessage.success('保存成功');
    const current = JSON.parse(localStorage.getItem('user') || '{}');
    current.real_name = profileForm.real_name;
    localStorage.setItem('user', JSON.stringify(current));
  } catch (e) {
    if (e !== false) console.error(e);
  }
};

const changePassword = async () => {
  try {
    await pwdFormRef.value.validate();
    await api.post('/settings/password', {
      old_password: pwdForm.old_password,
      new_password: pwdForm.new_password
    });
    ElMessage.success('密码修改成功，请重新登录');
    setTimeout(() => {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }, 1000);
  } catch (e) {
    if (e !== false) {
      const msg = e?.response?.data?.error;
      if (msg) ElMessage.error(msg);
      else console.error(e);
    }
  }
};

const beforeLogoUpload = (file) => {
  const allowed = ['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml'];
  if (!allowed.includes(file.type)) {
    ElMessage.error('仅支持 png/jpg/jpeg/gif/svg 格式');
    return false;
  }
  if (file.size > 2 * 1024 * 1024) {
    ElMessage.error('Logo 大小不能超过 2MB');
    return false;
  }
  return true;
};

const handleLogoUpload = async (options) => {
  const formData = new FormData();
  formData.append('logo', options.file);
  try {
    const res = await fetch('/api/settings/upload-logo', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
      body: formData
    });
    const data = await res.json();
    if (res.ok) {
      systemForm.system_logo = data.url;
      ElMessage.success('Logo 上传成功');
    } else {
      ElMessage.error(data.error || '上传失败');
    }
  } catch (e) {
    ElMessage.error('上传失败');
  }
};

const removeLogo = async () => {
  try {
    await ElMessageBox.confirm('确定要移除 Logo 吗？', '提示', { type: 'warning' });
    systemForm.system_logo = '';
    ElMessage.success('已移除 Logo，请保存配置以生效');
  } catch {}
};

const saveSystemConfig = async () => {
  if (!isAdmin.value) {
    ElMessage.warning('仅管理员可修改系统配置');
    return;
  }
  try {
    const res = await api.put('/settings/config', {
      system_name: systemForm.system_name,
      system_logo: systemForm.system_logo,
      warnings_enabled: systemForm.warnings_enabled
    });
    ElMessage.success('系统配置保存成功');
    localStorage.setItem('system_config', JSON.stringify({
      system_name: res.system_name,
      system_logo: res.system_logo
    }));
    systemForm.warnings_enabled = res.warnings_enabled !== false && res.warnings_enabled !== 'false';
  } catch (e) {
    const msg = e?.response?.data?.error;
    if (msg) ElMessage.error(msg);
    else console.error(e);
  }
};

const closingWarnings = ref(false);
const closeAllWarnings = async () => {
  if (!isAdmin.value) {
    ElMessage.warning('仅管理员可操作');
    return;
  }
  try {
    await ElMessageBox.confirm('确定要关闭所有用户当前的预警吗？', '提示', { type: 'warning' });
    closingWarnings.value = true;
    const res = await api.post('/warnings/close-all');
    ElMessage.success(`已关闭 ${res.closedCount || 0} 条预警`);
  } catch (e) {
    if (e !== 'cancel' && e !== false) {
      const msg = e?.response?.data?.error;
      if (msg) ElMessage.error(msg);
      else console.error(e);
    }
  } finally {
    closingWarnings.value = false;
  }
};

const resetPassword = async () => {
  if (!isAdmin.value) {
    ElMessage.warning('仅管理员可重置密码');
    return;
  }
  if (!adminForm.user_id || !adminForm.new_password) {
    ElMessage.warning('请填写用户 ID 和新密码');
    return;
  }
  try {
    await ElMessageBox.confirm(`确定要重置用户 ${adminForm.user_id} 的密码吗？`, '提示', { type: 'warning' });
    await api.post('/settings/reset-password', {
      user_id: adminForm.user_id,
      new_password: adminForm.new_password
    });
    ElMessage.success('密码重置成功');
    adminForm.new_password = '';
  } catch (e) {
    if (e !== 'cancel' && e !== false) {
      const msg = e?.response?.data?.error;
      if (msg) ElMessage.error(msg);
      else console.error(e);
    }
  }
};

onMounted(() => {
  loadData();
});
</script>

<style scoped>
.section-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 10px;
  padding-left: 8px;
  border-left: 3px solid #409EFF;
}
.logo-upload {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.logo-upload :deep(.el-upload) {
  width: 120px;
  height: 120px;
  border: 1px dashed #d9d9d9;
  border-radius: 6px;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.3s;
}
.logo-upload :deep(.el-upload:hover) {
  border-color: #409EFF;
}
.logo-uploader-icon {
  font-size: 28px;
  color: #8c939d;
}
.logo-preview {
  width: 100%;
  height: 100%;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.logo-preview img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.logo-mask {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: 12px;
  display: none;
  align-items: center;
  justify-content: center;
}
.logo-preview:hover .logo-mask {
  display: flex;
}
.logo-tips {
  font-size: 12px;
  color: #909399;
}
.no-permission {
  font-size: 12px;
  color: #E6A23C;
  margin-left: 10px;
}
.mono {
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  word-break: break-all;
}
.table-list {
  max-width: 500px;
}
.test-result {
  margin-top: 10px;
  max-width: 600px;
}
.suffix {
  color: #909399;
  font-size: 14px;
}
.db-tips {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
  line-height: 1.5;
}
.db-tips p {
  margin: 2px 0;
}
.import-detail {
  display: flex;
  align-items: center;
  padding: 2px 0;
  font-size: 13px;
}
</style>
