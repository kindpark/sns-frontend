import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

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
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { guest: true } },
    { path: '/signup', name: 'signup', component: () => import('@/views/SignupView.vue'), meta: { guest: true } },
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
