import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // 개발 중에는 Nginx 게이트웨이(기본 http://localhost)로 /api 를 프록시 -> CORS 불필요
  const target = env.VITE_PROXY_TARGET || 'http://localhost'
  // 알림(.NET, 8084)은 다른 서버다. 게이트웨이를 쓸 때는 nginx 가 나눠 주므로 같은 주소로 보내면 되고,
  // Spring 을 직접 띄울 때는 .env.development.local 에 VITE_NOTIFICATION_TARGET=http://localhost:8084 를 둔다
  const notificationTarget = env.VITE_NOTIFICATION_TARGET || target
  // 글·피드(post-feed-service, 8082). 게이트웨이를 쓸 때는 같은 주소, 직접 띄울 때는 VITE_POST_TARGET=http://localhost:8082
  const postTarget = env.VITE_POST_TARGET || target
  // 쪽지(chat, 8083). 게이트웨이를 쓸 때는 같은 주소, 직접 띄울 때는 VITE_CHAT_TARGET=http://localhost:8083
  const chatTarget = env.VITE_CHAT_TARGET || target

  /**
   * 브라우저 입장에서 /api 는 같은 출처(이 Vite 서버)다. 그런데 Origin 헤더를 그대로 넘기면
   * 백엔드 CORS 가 "http://192.168.x.x:5173 은 허용 목록에 없다" 며 403 을 낸다 (아이폰에서 접속할 때).
   * 같은 출처 요청이니 Origin 을 빼고 넘긴다. 운영의 nginx 게이트웨이도 같은 출처라 CORS 가 필요 없다.
   */
  const to = (t: string): ProxyOptions => ({
    target: t,
    changeOrigin: true,
    configure: (proxy) => proxy.on('proxyReq', (req) => req.removeHeader('origin'))
  })

  return {
    plugins: [vue()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      // 같은 Wi-Fi 의 아이폰에서 http://<PC IP>:5173 으로 열 수 있게 모든 네트워크 주소에서 받는다
      host: true,
      // 위에서부터 먼저 맞는 규칙을 쓴다. 더 구체적인 알림 경로를 /api 보다 앞에 둔다
      proxy: {
        '/api/v1/notifications': to(notificationTarget),
        // post-feed 가 주인인 경로. /users/{id}/posts(탭 목록·글 수)만 post-feed 이고 나머지 /users 는 user-service
        '/api/v1/chats': to(chatTarget),
        '/api/v1/posts': to(postTarget),
        '/api/v1/feeds': to(postTarget),
        '/api/v1/images': to(postTarget),
        '^/api/v1/users/[^/]+/posts': to(postTarget),
        // 나머지(auth·users·follows·profile·integrations)는 user-service
        '/api': to(target)
      }
    }
  }
})
