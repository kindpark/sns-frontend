import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // 개발 중에는 Nginx 게이트웨이(기본 http://localhost)로 /api 를 프록시 -> CORS 불필요
  const target = env.VITE_PROXY_TARGET || 'http://localhost'
  return {
    plugins: [vue()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      proxy: { '/api': { target, changeOrigin: true } }
    }
  }
})
