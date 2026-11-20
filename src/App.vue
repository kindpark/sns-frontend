<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { errorMessage } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useNotificationStore } from '@/stores/notifications'
import ImageViewer from '@/components/ImageViewer.vue'
import NotificationBell from '@/components/NotificationBell.vue'
import UserAvatar from '@/components/UserAvatar.vue'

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

// 글쓰기 창 밖에 파일을 잘못 놓으면 브라우저가 그 파일을 열어 앱을 벗어난다. 창 전체에서 기본 동작을 막는다
function blockStrayFileDrop(e: DragEvent) {
  if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
}
onMounted(() => {
  window.addEventListener('dragover', blockStrayFileDrop)
  window.addEventListener('drop', blockStrayFileDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', blockStrayFileDrop)
  window.removeEventListener('drop', blockStrayFileDrop)
})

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
      <RouterLink :to="{ name: 'profile', params: { id: auth.user.id } }" class="me" title="내 프로필">
        <UserAvatar :user-id="auth.user.id" :size="28" :name="auth.user.nickname" />
        <span>{{ auth.user.nickname }}</span>
        <small>#{{ auth.user.id }}</small>
      </RouterLink>
      <NotificationBell />
      <span v-if="logoutError" class="error">{{ logoutError }}</span>
      <button class="btn ghost" @click="logout">로그아웃</button>
    </nav>
  </header>

  <main class="container">
    <RouterView />
  </main>

  <Transition name="fade">
    <div v-if="notifications.toast" class="toast" role="status">{{ notifications.messageOf(notifications.toast) }}</div>
  </Transition>

  <ImageViewer />
</template>
