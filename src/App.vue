<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { errorMessage } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useNotificationStore } from '@/stores/notifications'
import NotificationBell from '@/components/NotificationBell.vue'

const auth = useAuthStore()
const notifications = useNotificationStore()
const router = useRouter()
const route = useRoute()

// 로그인 상태에 따라 SSE 연결/해제, 로그아웃(토큰 만료 포함) 시 로그인 화면으로 이동
watch(
  () => auth.isAuthenticated,
  (loggedIn) => {
    if (loggedIn) {
      notifications.start()
    } else {
      notifications.stop()
      if (route.meta.auth) router.push({ name: 'login' })
    }
  },
  { immediate: true }
)

const logoutError = ref('')

async function logout() {
  logoutError.value = ''
  try {
    await auth.logout()
  } catch (e) {
    logoutError.value = errorMessage(e)
  }
}
</script>

<template>
  <header class="topbar">
    <RouterLink to="/" class="brand">SNS Feed</RouterLink>
    <nav v-if="auth.user" class="nav">
      <span class="me">{{ auth.user.nickname }} <small>#{{ auth.user.id }}</small></span>
      <NotificationBell />
      <span v-if="logoutError" class="error">{{ logoutError }}</span>
      <button class="btn ghost" @click="logout">로그아웃</button>
    </nav>
  </header>

  <main class="container">
    <RouterView />
  </main>

  <Transition name="fade">
    <div v-if="notifications.toast" class="toast" role="status">{{ notifications.toast.message }}</div>
  </Transition>
</template>
