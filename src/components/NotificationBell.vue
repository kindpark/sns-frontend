<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useNotificationStore } from '@/stores/notifications'
import { timeAgo } from '@/utils/format'
import UserAvatar from '@/components/UserAvatar.vue'
import { useUserStore } from '@/stores/users'
import type { AppNotification } from '@/api/types'

const store = useNotificationStore()
const users = useUserStore()

/** 문구 아래 줄에 붙일 @아이디. 사람을 특정할 수 없으면 빈 문자열 */
function handleOf(n: AppNotification) {
  const actor = store.actorOf(n)
  return actor != null ? users.handle(actor) : ''
}
const router = useRouter()
const open = ref(false)
const root = ref<HTMLElement | null>(null)

function toggle() {
  open.value = !open.value
  if (open.value) store.markAllRead()
}

function go(n: AppNotification) {
  open.value = false
  router.push(store.targetOf(n))
}

function onDocClick(e: MouseEvent) {
  if (root.value && !root.value.contains(e.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocClick))
</script>

<template>
  <div ref="root" class="bell">
    <button class="btn ghost bell-btn" :aria-label="`알림 ${store.unreadCount}개`" @click="toggle">
      🔔
      <span v-if="store.unreadCount" class="badge">{{ store.unreadCount > 9 ? '9+' : store.unreadCount }}</span>
      <span
        class="dot"
        :class="{ on: store.connected }"
        :title="store.connected ? '실시간 연결됨' : store.available ? '연결 중…' : '알림 서비스에 연결할 수 없습니다'"
      />
    </button>

    <div v-if="open" class="dropdown">
      <p v-if="!store.available && !store.items.length" class="empty">알림 서비스에 연결할 수 없습니다.</p>
      <p v-else-if="!store.items.length" class="empty">새 알림이 없습니다.</p>
      <button v-for="n in store.items" :key="n.id" class="notif" :class="{ unread: !n.read }" @click="go(n)">
        <UserAvatar :user-id="store.actorOf(n) ?? 0" :size="32" />
        <span class="notif-text">
          <span>{{ store.messageOf(n) }}</span>
          <small>{{ handleOf(n) ? `${handleOf(n)} · ` : '' }}{{ timeAgo(n.createdAt) }}</small>
        </span>
      </button>
      <button v-if="store.nextCursor" class="notif more" :disabled="store.loadingMore" @click.stop="store.loadMore()">
        {{ store.loadingMore ? '불러오는 중…' : '이전 알림 더 보기' }}
      </button>
    </div>
  </div>
</template>
