// Swagger UI 初始化脚本（外置静态文件，避免内联脚本被 CSP script-src 'self' 拦截）
// 鉴权说明：页面与 API 同源，HttpOnly Cookie（das_token）由浏览器自动携带，
// Try it out 无需注入 Authorization 头。
window.ui = SwaggerUIBundle({
  url: '/api/docs/openapi.json',
  dom_id: '#swagger-ui',
  deepLinking: true,
  presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
  plugins: [SwaggerUIBundle.plugins.DownloadUrl],
  layout: 'StandaloneLayout',
  validatorUrl: null // 关闭在线校验徽章：避免把 API 地址外发给 validator.swagger.io，也消除 CSP img-src 拦截告警
});
