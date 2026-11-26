import { createApp } from 'vue';
import { createPinia } from 'pinia';
import type { Component } from 'vue';
import App from './App.vue';
import router from './router';
import './styles/design-tokens.css'; // Design Tokens 为唯一真源，须先于业务样式导入
import './style.css';

// Element Plus 按需引入：
// - 模板中的 <el-xxx /> 组件及其样式由 vite.config.js 中
//   unplugin-vue-components + ElementPlusResolver 自动注入，无需全局注册
// - ElMessage / ElMessageBox 在业务代码里以 JS 方式调用（不在模板里，
//   静态分析扫不到），它们的 JS 已由各文件显式 import，但样式必须在此
//   显式引入，否则消息提示与确认框会失去样式
import 'element-plus/es/components/message/style/css';
import 'element-plus/es/components/message-box/style/css';

// 仅注册模板中实际用到的 25 个图标（此前全量注册了上千个）
import {
  ArrowDown, Cellphone, CopyDocument, DataAnalysis, Delete, Document,
  Download, Expand, Files, Finished, Fold, Goods, Lock, Monitor, Odometer,
  Plus, Reading, Refresh, Setting, Sort, SwitchButton, Tools, TopRight, Upload, User, View, Menu
} from '@element-plus/icons-vue';

interface IconComponent {
  [key: string]: Component<any, any, any>;
}

const icons: IconComponent = {
  ArrowDown, Cellphone, CopyDocument, DataAnalysis, Delete, Document,
  Download, Expand, Files, Finished, Fold, Goods, Lock, Monitor, Odometer,
  Plus, Reading, Refresh, Setting, Sort, SwitchButton, Tools, TopRight, Upload, User, View, Menu
};

const app = createApp(App);

// 注册 Pinia，用于管理认证会话状态（HttpOnly Cookie 模式）
app.use(createPinia());
app.use(router);

for (const [key, component] of Object.entries(icons)) {
  app.component(key, component);
}

app.mount('#app');
