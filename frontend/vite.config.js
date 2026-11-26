import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

export default defineConfig(({ mode }) => {
  // 开发代理后端地址来自 VITE_API_PROXY_TARGET（可在 .env.development 配置），未设置时回退默认
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:3000'
  const devPort = Number(env.VITE_DEV_PORT || 5173)
  return {
  plugins: [
    vue(),
    // Element Plus 按需引入：模板组件由 Components 解析；
    // ElMessage / ElMessageBox 等以 JS 方式调用的组件由 AutoImport 解析，
    // 两者都会自动带上对应样式，避免全量引入 element-plus/dist/index.css
    AutoImport({
      resolvers: [ElementPlusResolver()]
    }),
    Components({
      resolvers: [ElementPlusResolver()]
    })
  ],
  server: {
    port: devPort,
    strictPort: true,
    host: true,
    proxy: {
      // changeOrigin 必须为 false（保留浏览器原始 Host）：
      // 后端二维码用 req.get('host') 生成扫码落地链接 /asset/<code>，
      // 若被改写，扫码会打到无此路由的后端导致 404
      '/api': {
        target: apiProxyTarget,
        changeOrigin: false
      }
    }
  },
  build: {
    // 依赖分包：echarts / xlsx 仅被懒加载路由使用，拆成独立 chunk 便于长缓存。
    // 注意：element-plus 不能放进 manualChunks——按需引入后各路由只引用自己用到的
    // 组件，若强制合并为单一 chunk，入口对 ElMessage 的依赖会把整块（含所有懒加载
    // 路由的组件）拖进首屏关键路径，实测让首屏多出约 850 KB。
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return null;

          // Windows 路径分隔符统一，便于匹配
          const p = id.replace(/\\/g, '/');

          if (p.includes('node_modules/echarts') || p.includes('node_modules/zrender')) {
            return 'echarts';
          }
          if (p.includes('node_modules/exceljs') || p.includes('node_modules/archiver') || p.includes('node_modules/unzipper')) {
            return 'exceljs';
          }
          if (
            p.includes('node_modules/vue/') ||
            p.includes('node_modules/@vue/') ||
            p.includes('node_modules/vue-router/') ||
            p.includes('node_modules/pinia/')
          ) {
            return 'vue-vendor';
          }
          return null;
        }
      }
    }
  },
    test: {
      environment: 'jsdom',
      globals: true,
      // e2e/ 由 playwright.config.ts 独立驱动；限定单测仅扫描 src/，
      // 避免 vitest 误加载 Playwright 用例导致 CI 失败。
      include: ['src/**/*.{test,spec}.{js,ts}']
    }
  }
})
