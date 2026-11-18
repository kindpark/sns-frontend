import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // 개발 중에는 Nginx 게이트웨이(기본 http://localhost)로 /api 를 프록시 -> CORS 불필요
  const target = env.VITE_PROXY_TARGET || 'http://localhost'
  // 알림(.NET, 8084)은 다른 서버다. 게이트웨이를 쓸 때는 nginx 가 나눠 주므로 같은 주소로 보내면 되고,
  // Spring 을 직접 띄울 때는 .env.development.local 에 VITE_NOTIFICATION_TARGET=http://localhost:8084 를 둔다
  const notificationTarget = env.VITE_NOTIFICATION_TARGET || target
  return {
    plugins: [vue()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      // 위에서부터 먼저 맞는 규칙을 쓴다. 더 구체적인 알림 경로를 /api 보다 앞에 둔다
      proxy: {
        '/api/v1/notifications': { target: notificationTarget, changeOrigin: true },
        '/api': { target, changeOrigin: true }
      }
    }
  }
})
