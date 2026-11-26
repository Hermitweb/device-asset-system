// 前端运行时部署配置（部署后可直接修改本文件，无需重新构建前端）
// 说明：
// - API_BASE：后端 API 前缀。前后端同源部署时保持 '/api' 即可；
//   若后端部署在独立域名/端口，可改为 'https://api.example.com/api'。
// - 修改后强制刷新浏览器（Ctrl+F5）以绕过缓存。
window.__APP_CONFIG__ = window.__APP_CONFIG__ || {
  API_BASE: '/api'
};
