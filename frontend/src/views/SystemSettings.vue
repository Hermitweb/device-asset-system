<template>
  <div>
    <div class="page-header">
      <span class="page-title">系统设置</span>
    </div>

    <el-row :gutter="20" class="settings-layout-row">
      <el-col :xs="24" :lg="14">
        <div class="card settings-card">
          <el-tabs v-model="activeTab">
            <el-tab-pane label="个人资料" name="profile">
              <el-form ref="profileFormRef" :model="profileForm" :rules="profileRules" label-width="100px" style="max-width: 500px">
                <el-form-item label="用户名" prop="username">
                  <el-input v-model="profileForm.username" placeholder="3-30 位字母/数字/点/下划线/连字符" />
                </el-form-item>
                <el-form-item label="姓名" prop="real_name">
                  <el-input v-model="profileForm.real_name" placeholder="请输入真实姓名" />
                </el-form-item>
                <el-form-item label="角色">
                  <el-select v-model="profileForm.role" style="width: 100%">
                    <el-option v-for="(r, k) in roleOptions" :key="k" :label="r" :value="k" />
                  </el-select>
                  <span v-if="!isAdmin" class="no-permission">仅管理员可修改</span>
                </el-form-item>
                <el-form-item label="创建时间">
                  <el-input v-model="profileForm.created_at" disabled />
                </el-form-item>
              </el-form>
              <div v-if="!isAdmin" class="no-permission">普通用户仅可修改姓名</div>
              <div class="form-actions">
                <el-button @click="loadProfile">取消</el-button>
                <el-button type="primary" @click="saveProfile" :loading="savingProfile">保存修改</el-button>
              </div>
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
                <el-form-item label="数据库类型"><el-input v-model="panelForm['dbInfo.type']" /></el-form-item>
                <el-form-item label="连接状态"><el-input v-model="panelForm['dbInfo.connected']" /></el-form-item>
                <el-form-item label="连接地址"><el-input v-model="panelForm['dbInfo.database_path']" /></el-form-item>
                <el-form-item label="数据表数"><el-input v-model="panelForm['dbInfo.tables_count']" /></el-form-item>
                <el-form-item v-if="dbInfo?.tables?.length" label="数据表列表">
                  <div class="table-list">
                    <el-tag v-for="t in dbInfo.tables" :key="t" size="small" style="margin: 2px">{{ t }}</el-tag>
                  </div>
                </el-form-item>
                <el-form-item label="服务器时间"><el-input v-model="panelForm['dbInfo.server_time']" /></el-form-item>
                <el-form-item>
                  <el-button type="primary" :loading="panelSaving" @click="savePanelFields">保存连接信息</el-button>
                  <el-button @click="loadPanelFields">取消</el-button>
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
                  <el-button type="warning" :loading="backingUp" @click="handleBackup" style="margin-left: 10px">立即备份</el-button>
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
                  <el-input v-model="adminForm.new_password" type="password" show-password placeholder="至少 8 位，含字母和数字" />
                </el-form-item>
                <el-form-item>
                  <el-button type="warning" @click="resetPassword">重置密码</el-button>
                  <span class="db-tips" style="margin-left: 10px">也可在「用户管理」中按用户名重置</span>
                </el-form-item>
              </el-form>
            </el-tab-pane>

            <el-tab-pane v-if="isAdmin" label="运行配置" name="runtime">
              <div class="runtime-config">
                <el-alert type="info" :closable="false" show-icon style="margin-bottom: 16px">
                  所有配置持久化到数据库，部署后无需修改源码或 .env。标注「重启生效」的项保存后需重启后端服务；其余即时生效。
                  敏感项（如 JWT 密钥）不会回显明文，留空表示不修改。
                </el-alert>
                <div v-loading="configLoading">
                  <div v-for="group in configGroups" :key="group.name" class="config-group">
                    <el-divider content-position="left">{{ group.name }}</el-divider>
                    <el-row :gutter="16">
                      <el-col v-for="item in group.items" :key="item.key" :xs="24" :md="12" class="config-item-col">
                        <div class="config-item">
                          <div class="config-label">
                            <span>{{ item.label }}</span>
                            <el-tag v-if="item.restart" size="small" type="warning" effect="plain">重启生效</el-tag>
                            <el-tag v-if="item.source === 'env'" size="small" type="info" effect="plain">来自环境变量</el-tag>
                            <el-tag v-if="item.masked" size="small" type="success" effect="plain">已加密存储</el-tag>
                          </div>
                          <el-input
                            v-if="item.type === 'string'"
                            v-model="runtimeValues[item.key]"
                            :type="item.key.includes('Secret') ? 'password' : 'text'"
                            :placeholder="item.key.includes('Secret') ? (item.masked ? '已配置，留空则不修改' : '请输入') : ''"
                            :show-password="item.key.includes('Secret')"
                            size="small"
                          />
                          <el-input-number
                            v-else-if="item.type === 'number'"
                            v-model="runtimeValues[item.key]"
                            :min="item.min"
                            :max="item.max"
                            size="small"
                            controls-position="right"
                            style="width: 100%"
                          />
                          <el-switch
                            v-else-if="item.type === 'boolean'"
                            v-model="runtimeValues[item.key]"
                          />
                          <div class="config-hint">{{ item.hint }}</div>
                        </div>
                      </el-col>
                    </el-row>
                  </div>
                </div>
                <div class="config-actions">
                  <el-button type="primary" :loading="configSaving" @click="saveRuntimeConfig">保存配置</el-button>
                  <el-button @click="loadRuntimeConfig">取消/重新加载</el-button>
                  <el-dropdown @command="handleResetConfig" style="margin-left: 8px">
                    <el-button>重置为默认 <el-icon><ArrowDown /></el-icon></el-button>
                    <template #dropdown>
                      <el-dropdown-menu>
                        <el-dropdown-item command="all">重置全部配置</el-dropdown-item>
                        <el-dropdown-item v-for="item in restartConfigKeys" :key="item.key" :command="item.key">
                          重置：{{ item.label }}
                        </el-dropdown-item>
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                </div>
                <div v-if="configResult" class="test-result">
                  <el-alert
                    :title="configResult.success ? '配置已保存' : '保存失败'"
                    :type="configResult.success ? 'success' : 'error'"
                    :description="configResult.message"
                    show-icon
                    :closable="false"
                  />
                </div>
              </div>
            </el-tab-pane>
          </el-tabs>
        </div>
      </el-col>

      <el-col :xs="24" :lg="10">
        <div class="card settings-card">
          <div class="section-header-row">
            <div class="section-title">系统信息</div>
          </div>
          <el-form label-position="left" label-width="90px" size="small" class="panel-form">
            <el-form-item label="系统名称"><el-input v-model="panelForm['systemInfo.system_name']" /></el-form-item>
            <el-form-item label="系统版本"><el-input v-model="panelForm['systemInfo.version']" /></el-form-item>
            <el-form-item label="数据库"><el-input v-model="panelForm['systemInfo.database']" /></el-form-item>
            <el-form-item label="服务器时间"><el-input v-model="panelForm['systemInfo.server_time']" /></el-form-item>
          </el-form>

          <div class="section-title" style="margin-top: 16px">资产统计</div>
          <el-form label-position="left" label-width="90px" size="small" class="panel-form">
            <el-form-item label="资产总数"><el-input v-model="panelForm['systemInfo.counts.assets']" /></el-form-item>
            <el-form-item label="正常使用"><el-input v-model="panelForm['systemInfo.counts.assets_in_use']" /></el-form-item>
            <el-form-item label="闲置"><el-input v-model="panelForm['systemInfo.counts.assets_idle']" /></el-form-item>
            <el-form-item label="维修中"><el-input v-model="panelForm['systemInfo.counts.assets_repair']" /></el-form-item>
            <el-form-item label="已报废"><el-input v-model="panelForm['systemInfo.counts.assets_scrapped']" /></el-form-item>
          </el-form>

          <div class="section-title" style="margin-top: 16px">数据统计</div>
          <el-form label-position="left" label-width="90px" size="small" class="panel-form">
            <el-form-item label="用户数"><el-input v-model="panelForm['systemInfo.counts.users']" /></el-form-item>
            <el-form-item label="资产类别"><el-input v-model="panelForm['systemInfo.counts.categories']" /></el-form-item>
            <el-form-item label="部门"><el-input v-model="panelForm['systemInfo.counts.departments']" /></el-form-item>
            <el-form-item label="供应商"><el-input v-model="panelForm['systemInfo.counts.suppliers']" /></el-form-item>
            <el-form-item label="存放地点"><el-input v-model="panelForm['systemInfo.counts.locations']" /></el-form-item>
            <el-form-item label="操作日志"><el-input v-model="panelForm['systemInfo.counts.logs']" /></el-form-item>
          </el-form>

          <div v-if="isAdmin" class="panel-actions">
            <el-button type="primary" size="small" :loading="panelSaving" @click="savePanelFields">保存</el-button>
            <el-button size="small" @click="loadPanelFields">取消</el-button>
          </div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Plus, ArrowDown } from '@element-plus/icons-vue';
import api from '../api';
import { useAuthStore } from '../stores/auth';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const activeTab = ref('profile');
const profileFormRef = ref();
const pwdFormRef = ref();
const systemInfo = ref(null);
const dbInfo = ref(null);
const testResult = ref(null);
const testing = ref(false);
const applying = ref(false);
const backingUp = ref(false);

// 手动备份入口：此前 /settings/backup 只有后端能力、界面无按钮，管理员无法在控制台执行
const handleBackup = async () => {
  backingUp.value = true;
  try {
    const res = await api.post('/settings/backup');
    ElMessage.success(`备份完成：${res?.file || ''}`);
  } finally {
    backingUp.value = false;
  }
};
const repairingDb = ref(false);
const initializingDb = ref(false);

const user = computed(() => authStore.user);
const isAdmin = computed(() => authStore.isAdmin);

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
  id: null,
  username: '',
  real_name: '',
  role: '',
  created_at: ''
});

const savingProfile = ref(false);
const roleOptions = ref({ admin: '管理员', manager: '资产管理员', operator: '操作员', viewer: '查看者', user: '普通用户' });

// ---- 系统信息 / 统计 / 连接信息：就地可编辑字段 ----
const panelForm = reactive<Record<string, string>>({});
const panelSaving = ref(false);
const PANEL_PATHS = [
  'systemInfo.system_name', 'systemInfo.version', 'systemInfo.database', 'systemInfo.server_time',
  'systemInfo.counts.assets', 'systemInfo.counts.assets_in_use', 'systemInfo.counts.assets_idle',
  'systemInfo.counts.assets_repair', 'systemInfo.counts.assets_scrapped',
  'systemInfo.counts.users', 'systemInfo.counts.categories', 'systemInfo.counts.departments',
  'systemInfo.counts.suppliers', 'systemInfo.counts.locations', 'systemInfo.counts.logs',
  'dbInfo.type', 'dbInfo.connected', 'dbInfo.database_path', 'dbInfo.tables_count', 'dbInfo.server_time'
];

// 从接口返回的真实值填充编辑模型（后端已合并持久化的编辑值）
const loadPanelFields = () => {
  const si: any = systemInfo.value || {};
  const di: any = dbInfo.value || {};
  const counter = si.counts || {};
  const values: Record<string, any> = {
    'systemInfo.system_name': si.system_name,
    'systemInfo.version': si.version,
    'systemInfo.database': si.database,
    'systemInfo.server_time': si.server_time,
    'systemInfo.counts.assets': counter.assets,
    'systemInfo.counts.assets_in_use': counter.assets_in_use,
    'systemInfo.counts.assets_idle': counter.assets_idle,
    'systemInfo.counts.assets_repair': counter.assets_repair,
    'systemInfo.counts.assets_scrapped': counter.assets_scrapped,
    'systemInfo.counts.users': counter.users,
    'systemInfo.counts.categories': counter.categories,
    'systemInfo.counts.departments': counter.departments,
    'systemInfo.counts.suppliers': counter.suppliers,
    'systemInfo.counts.locations': counter.locations,
    'systemInfo.counts.logs': counter.logs,
    'dbInfo.type': di.type,
    'dbInfo.connected': di.connected,
    'dbInfo.database_path': di.database_path,
    'dbInfo.tables_count': di.tables_count,
    'dbInfo.server_time': di.server_time
  };
  for (const p of PANEL_PATHS) panelForm[p] = values[p] === undefined || values[p] === null ? '' : String(values[p]);
};

const savePanelFields = async () => {
  panelSaving.value = true;
  try {
    const overrides: Record<string, string> = {};
    for (const p of PANEL_PATHS) overrides[p] = panelForm[p] ?? '';
    const res = await api.put('/runtime-config/display-overrides', { overrides });
    ElMessage.success(res.message || '已保存');
    // 重新拉取真实数据（已合并保存值），并同步编辑模型
    await Promise.all([loadSystemInfoOnly(), isAdmin.value ? loadDbInfo() : Promise.resolve()]);
    loadPanelFields();
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '保存失败');
  } finally {
    panelSaving.value = false;
  }
};

const profileRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { pattern: /^[A-Za-z0-9_.-]{3,30}$/, message: '3-30 位字母/数字/点/下划线/连字符', trigger: 'blur' }
  ],
  real_name: [{ required: true, message: '请输入真实姓名', trigger: 'blur' }],
  created_at: [
    { pattern: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/, message: '格式应为 YYYY-MM-DD HH:mm:ss', trigger: 'blur' }
  ]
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

// ---- 运行配置 ----
const configGroups = ref([]);
const runtimeValues = reactive({});
const configLoading = ref(false);
const configSaving = ref(false);
const configResult = ref(null);
const restartConfigKeys = computed(() => {
  const keys = [];
  for (const g of configGroups.value) {
    for (const i of g.items) if (i.restart) keys.push(i);
  }
  return keys;
});

const loadRuntimeConfig = async () => {
  configLoading.value = true;
  configResult.value = null;
  try {
    const data = await api.get('/runtime-config/list');
    configGroups.value = data.groups || [];
    // 用当前值填充编辑模型（敏感项为空字符串表示不修改）
    for (const g of configGroups.value) {
      for (const i of g.items) {
        runtimeValues[i.key] = i.value;
      }
    }
  } catch (e) {
    ElMessage.error(e?.response?.data?.error || '加载运行配置失败');
  } finally {
    configLoading.value = false;
  }
};

const saveRuntimeConfig = async () => {
  configSaving.value = true;
  configResult.value = null;
  try {
    // 敏感项留空时不提交，避免清空已配置密钥
    const values = {};
    for (const g of configGroups.value) {
      for (const i of g.items) {
        const v = runtimeValues[i.key];
        if (i.key.includes('Secret') && (v === '' || v === undefined || v === null)) continue;
        values[i.key] = v;
      }
    }
    const res = await api.put('/runtime-config/values', { values });
    configResult.value = { success: true, message: res.message };
    ElMessage.success(res.message);
    await loadRuntimeConfig();
  } catch (e) {
    const msg = e?.response?.data?.error || '保存配置失败';
    configResult.value = { success: false, message: msg };
    ElMessage.error(msg);
  } finally {
    configSaving.value = false;
  }
};

const handleResetConfig = async (command) => {
  try {
    const keys = command === 'all' ? undefined : [command];
    await ElMessageBox.confirm(
      command === 'all' ? '确定重置全部运行配置为环境变量/默认值吗？' : `确定重置该配置为默认值吗？`,
      '重置配置',
      { type: 'warning' }
    );
    const res = await api.post('/runtime-config/reset', { keys });
    ElMessage.success(res.message);
    await loadRuntimeConfig();
  } catch (e) {
    if (e !== 'cancel' && e !== false) {
      ElMessage.error(e?.response?.data?.error || '重置失败');
    }
  }
};

const importTargetName = ref('imported_data');
const importingData = ref(false);
const importResult = ref(null);

const roleText = (role) => ({ admin: '管理员', user: '普通用户' }[role] || role);

const logoUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return path;
};

const loadProfile = async () => {
  try {
    const data = await api.get('/settings/profile');
    Object.assign(profileForm, data);
  } catch (e) { console.error(e); }
};

// 加载角色下拉选项（失败时回退到内置项，不阻塞资料加载）
const loadRoleOptions = async () => {
  try {
    const roles = await api.get('/permissions/roles');
    if (roles && Object.keys(roles).length) {
      const opts = {};
      for (const [k, v] of Object.entries(roles)) opts[k] = v.name || k;
      roleOptions.value = opts;
    }
  } catch { /* 使用默认选项 */ }
};

const loadData = async () => {
  await loadProfile();
  await loadRoleOptions();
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
    await Promise.all([loadDbInfo(), loadDbConfig(), loadRuntimeConfig()]);
  }
  loadPanelFields();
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
  loadPanelFields();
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
  try {
    await profileFormRef.value.validate();
  } catch {
    return;
  }
  savingProfile.value = true;
  try {
    if (isAdmin.value) {
      // 管理员可编辑全部字段（含用户名/角色/创建时间）
      const res = await api.put('/settings/profile/admin', {
        id: profileForm.id,
        username: profileForm.username,
        real_name: profileForm.real_name,
        role: profileForm.role,
        created_at: profileForm.created_at
      });
      Object.assign(profileForm, res);
      if (authStore.user) {
        authStore.user.username = res.username;
        authStore.user.real_name = res.real_name;
        authStore.user.role = res.role;
      }
    } else {
      // 普通用户仅可修改姓名（后端 PUT /profile 只接收该字段）
      await api.put('/settings/profile', { real_name: profileForm.real_name });
      if (authStore.user) authStore.user.real_name = profileForm.real_name;
    }
    ElMessage.success('保存成功');
  } catch (e) {
    const msg = e?.response?.data?.error;
    if (msg) ElMessage.error(msg);
    else if (e !== false) console.error(e);
  } finally {
    savingProfile.value = false;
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
    // 清除强制改密标记并注销当前会话，跳转登录页
    authStore.forcePwdChange = false;
    await authStore.logout();
    window.location.href = '/login';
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
    // 使用 api 实例（withCredentials 自动携带 HttpOnly Cookie，无需手动注入令牌）
    const data = await api.post('/settings/upload-logo', formData);
    systemForm.system_logo = data.url;
    ElMessage.success('Logo 上传成功');
  } catch (e) {
    const msg = e?.response?.data?.error;
    if (msg) ElMessage.error(msg);
    else ElMessage.error('上传失败');
  }
};

const removeLogo = async () => {
  try {
    await ElMessageBox.confirm('确定要移除 Logo 吗？移除后将恢复默认图标。', '移除 Logo', { type: 'error', confirmButtonText: '移除', confirmButtonClass: 'el-button--danger' });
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
    await ElMessageBox.confirm('确定要关闭所有用户当前的预警吗？关闭后需重新触发才会生成。', '关闭全部预警', { type: 'warning', confirmButtonText: '关闭' });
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
    await ElMessageBox.confirm(`确定要重置用户 ${adminForm.user_id} 的密码吗？原密码将立即失效。`, '重置密码', { type: 'warning', confirmButtonText: '重置' });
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
  const tab = route.query.tab as string;
  if (tab && ['profile', 'password', 'system', 'warning', 'database', 'admin', 'runtime'].includes(tab)) {
    activeTab.value = tab;
  }
  loadData();
});
</script>

<style scoped>
/* 左右两栏卡片等高，避免个人资料 Tab 内容少时底边参差 */
.settings-layout-row {
  align-items: stretch;
}
.settings-card {
  height: 100%;
}
.section-title {
  font-size: var(--font-size-base);
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom:var(--spacing-1_25);
  padding-left:var(--spacing-sm);
  border-left: 3px solid var(--primary-color);
}
.logo-upload {
  display: flex;
  flex-direction: column;
  gap:var(--spacing-1_25);
}
.logo-upload :deep(.el-upload) {
  width: 120px;
  height: 120px;
  border: 1px dashed var(--border-color-dashed);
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
  border-color: var(--primary-color);
}
.logo-uploader-icon {
  font-size: var(--font-size-4xl);
  color: var(--icon-color-muted);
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
  color: var(--color-white);
  font-size: var(--font-size-xs);
  display: none;
  align-items: center;
  justify-content: center;
}
.logo-preview:hover .logo-mask {
  display: flex;
}
.logo-tips {
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
}
.no-permission {
  font-size: var(--font-size-xs);
  color: var(--warning-color);
  margin-left:var(--spacing-1_25);
}
.mono {
  font-family: Consolas, Monaco, monospace;
  font-size: var(--font-size-xs);
  word-break: break-all;
}
.table-list {
  max-width: 500px;
}
.test-result {
  margin-top:var(--spacing-1_25);
  max-width: 600px;
}
.suffix {
  color: var(--text-secondary);
  font-size: var(--font-size-base);
}
.db-tips {
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
  margin-top:var(--spacing-1_25);
  line-height: 1.5;
}
.db-tips p {
  margin:2px 0;
}
.import-detail {
  display: flex;
  align-items: center;
  padding:2px 0;
  font-size: var(--font-size-sm);
}
.runtime-config {
  max-width: 900px;
  padding:2px 0 0;
}
.config-group {
  margin-bottom:var(--spacing-1_25);
}
.config-item-col {
  margin-bottom:var(--spacing-sm);
}
.config-item {
  padding:var(--spacing-0_75) var(--spacing-xs);
}
.config-label {
  display: flex;
  align-items: center;
  gap:var(--spacing-0_75);
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom:var(--spacing-0_75);
  flex-wrap: wrap;
}
.config-hint {
  font-size: var(--font-size-xs);
  color: var(--text-secondary);
  margin-top:var(--spacing-lg);
  line-height: 1.4;
}
.config-actions {
  margin-top:var(--spacing-lg);
  display: flex;
  align-items: center;
  gap:var(--spacing-1_25);
}
.section-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.section-header-row .section-title {
  margin-bottom:var(--spacing-1_25);
}
.panel-form :deep(.el-form-item) {
  margin-bottom:var(--spacing-sm);
}
.panel-actions {
  margin-top: var(--spacing-lg);
  padding-top: var(--spacing-md);
  display: flex;
  gap: var(--spacing-sm);
  justify-content: flex-end;
  border-top: 1px solid var(--border-color-lighter);
}
</style>































