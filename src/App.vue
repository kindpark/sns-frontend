<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { errorMessage } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { useNotificationStore } from '@/stores/notifications'
import { useChatStore } from '@/stores/chats'
import ImageViewer from '@/components/ImageViewer.vue'
import NotificationBell from '@/components/NotificationBell.vue'
import UserAvatar from '@/components/UserAvatar.vue'

const auth = useAuthStore()
const notifications = useNotificationStore()
const chats = useChatStore()
const router = useRouter()
const route = useRoute()

// 로그인 상태에 따라 SSE 연결/해제, 로그아웃(토큰 만료 포함) 시 로그인 화면으로 이동
watch(
  () => auth.isAuthenticated,
  (loggedIn) => {
    if (loggedIn) {
      notifications.start()
      chats.start()
    } else {
      notifications.stop()
      chats.stop()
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

/** 토스트를 누르면 그 알림·쪽지로 간다 */
function openToast() {
  const to = notifications.toast?.to
  notifications.dismissToast()
  if (to) router.push(to)
}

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
      <RouterLink
        v-if="chats.available"
        :to="{ name: 'chats' }"
        class="btn ghost bell-btn"
        :aria-label="`쪽지${chats.unread ? `, 안 읽은 쪽지 ${chats.unread}개` : ''}`"
        title="쪽지"
      >
        📩
        <span v-if="chats.unread" class="badge">{{ chats.unread > 9 ? '9+' : chats.unread }}</span>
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
    <button v-if="notifications.toast" class="toast" role="status" @click="openToast">
      {{ notifications.toast.text }}
    </button>
  </Transition>

  <ImageViewer />
</template>
