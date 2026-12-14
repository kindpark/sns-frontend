import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { PASSWORD_RESET_ENABLED } from '@/config/features'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'feed', component: () => import('@/views/FeedView.vue'), meta: { auth: true } },
    {
      path: '/posts/:id(\\d+)',
      name: 'post',
      component: () => import('@/views/PostDetailView.vue'),
      props: (route) => ({ id: Number(route.params.id) }),
      meta: { auth: true }
    },
    {
      path: '/users/:id(\\d+)',
      name: 'profile',
      component: () => import('@/views/ProfileView.vue'),
      props: (route) => ({ id: Number(route.params.id) }),
      meta: { auth: true }
    },
    {
      path: '/users/:id(\\d+)/followers',
      name: 'followers',
      component: () => import('@/views/FollowListView.vue'),
      props: (route) => ({ id: Number(route.params.id), kind: 'followers' }),
      meta: { auth: true }
    },
    {
      path: '/users/:id(\\d+)/followings',
      name: 'followings',
      component: () => import('@/views/FollowListView.vue'),
      props: (route) => ({ id: Number(route.params.id), kind: 'followings' }),
      meta: { auth: true }
    },
    { path: '/messages', name: 'chats', component: () => import('@/views/ChatListView.vue'), meta: { auth: true } },
    {
      // ?with=상대 id: 방 API 가 상대를 따로 알려 주지 않아서 목록·프로필에서 넘겨준다 (없으면 메시지에서 찾는다)
      path: '/messages/:roomId(\\d+)',
      name: 'chat-room',
      component: () => import('@/views/ChatRoomView.vue'),
      props: (route) => ({
        roomId: Number(route.params.roomId),
        withId: Number(route.query.with) || null
      }),
      meta: { auth: true }
    },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { guest: true } },
    { path: '/signup', name: 'signup', component: () => import('@/views/SignupView.vue'), meta: { guest: true } },
    { path: '/find-id', name: 'find-id', component: () => import('@/views/FindIdView.vue'), meta: { guest: true } },
    // 비밀번호 재설정은 보안 문제로 임시로 끔 (@/config/features.ts). 꺼져 있으면 라우트를 등록하지 않아서
    // 주소를 직접 쳐도 아래 catch-all 에 걸려 홈으로 간다
    ...(PASSWORD_RESET_ENABLED
      ? [
          {
            path: '/password-reset',
            name: 'password-reset',
            component: () => import('@/views/PasswordResetRequestView.vue'),
            meta: { guest: true }
          },
          // 메일 링크로 들어오는 화면. 로그인 상태와 상관없이 열 수 있어야 해서 guest 를 붙이지 않는다.
          // 링크 형식: /password-reset/confirm#token=<토큰>
          {
            path: '/password-reset/confirm',
            name: 'password-reset-confirm',
            component: () => import('@/views/PasswordResetConfirmView.vue')
          }
        ]
      : []),
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ]
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.restore() // 새로고침 직후 로그인 상태를 알 때까지 기다린다
  if (to.meta.auth && !auth.isAuthenticated) return { name: 'login', query: { redirect: to.fullPath } }
  if (to.meta.guest && auth.isAuthenticated) return { name: 'feed' }
})

export default router
