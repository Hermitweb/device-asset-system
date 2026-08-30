import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

export default defineConfig({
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
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': 'http://localhost:3000'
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
          if (p.includes('node_modules/xlsx')) {
            return 'xlsx';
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
    globals: true
  }
})
