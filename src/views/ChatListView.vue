<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { chatApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { ChatRoom } from '@/api/types'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chats'
import { useUserStore } from '@/stores/users'
import { timeAgo } from '@/utils/format'

/** 목록을 다시 받는 간격 (실시간이 아니라서). 첫 페이지만 새로 받는다 */
const POLL_MS = 15_000

const router = useRouter()
const auth = useAuthStore()
const chats = useChatStore()
const users = useUserStore()

const rooms = ref<ChatRoom[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const error = ref('')
const missing = ref(false)
let timer: number | undefined
/** 더 보기를 한 번이라도 눌렀나. 그러면 주기적 갱신이 뒤쪽 페이지를 지우지 않게 한다 */
let loadedMore = false

/** 방 목록 한 줄의 미리보기 문구 */
function preview(room: ChatRoom): string {
  const m = room.lastMessage
  if (!m) return ''
  if (m.deleted) return '삭제된 메시지입니다'
  return (m.senderId === auth.user?.id ? '나: ' : '') + (m.content ?? '')
}

/** 같은 방이 두 페이지에 걸쳐 오면(그 사이 새 메시지로 순서가 바뀜) 최신 것 하나만 남긴다 */
function mergeRooms(list: ChatRoom[], append: boolean) {
  const byId = new Map<number, ChatRoom>()
  for (const r of append ? [...rooms.value, ...list] : list) byId.set(r.id, r)
  const merged = [...byId.values()]
  merged.sort((a, b) => (b.lastMessage?.id ?? 0) - (a.lastMessage?.id ?? 0))
  rooms.value = merged
}

async function load(reset: boolean) {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const { data } = await chatApi.rooms(reset ? null : nextCursor.value)
    // 이미 아는 사람도 다시 조회한다: 그사이 탈퇴하거나 이름을 바꿨으면 새로고침 없이 반영된다
    await users.refresh(data.rooms.map((r) => r.otherUserId))
    if (reset && !loadedMore) {
      mergeRooms(data.rooms, false)
      nextCursor.value = data.nextCursor
    } else if (reset) {
      // 더 보기로 뒤쪽 페이지까지 받아 둔 상태: 첫 페이지만 덮어쓰고 커서는 그대로 둔다
      mergeRooms(data.rooms, true)
    } else {
      loadedMore = true
      mergeRooms(data.rooms, true)
      nextCursor.value = data.nextCursor
    }
  } catch (e) {
    if (isMissingApi(e)) missing.value = true
    else error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}

function open(room: ChatRoom) {
  router.push({ name: 'chat-room', params: { roomId: room.id }, query: { with: room.otherUserId } })
}

function goBack() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'feed' })
}

onMounted(() => {
  void load(true)
  void chats.refreshUnread()
  timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') void load(true)
  }, POLL_MS)
})
onBeforeUnmount(() => window.clearInterval(timer))

// SSE 로 새 쪽지 신호가 오면 순서·미리보기·안 읽은 수를 바로 다시 받는다
watch(
  () => chats.incoming,
  () => void load(true)
)
</script>

<template>
  <div class="page-head">
    <button class="btn ghost icon" aria-label="뒤로" @click="goBack">←</button>
    <h2>쪽지</h2>
  </div>

  <p v-if="missing" class="notice">쪽지 서비스(<code>/api/v1/chats</code>)에 연결할 수 없습니다.</p>
  <p v-if="error" class="error">{{ error }}</p>

  <ul v-if="rooms.length" class="card chat-rooms">
    <li v-for="room in rooms" :key="room.id">
      <button class="chat-room-row" :class="{ unread: (room.unreadCount ?? 0) > 0 }" @click="open(room)">
        <UserAvatar :user-id="room.otherUserId" :size="44" />
        <span class="chat-room-text">
          <span class="chat-room-top">
            <strong>{{ users.name(room.otherUserId) }}</strong>
            <small class="muted">{{ users.handle(room.otherUserId) }}</small>
            <small v-if="room.lastMessage" class="muted chat-room-time">· {{ timeAgo(room.lastMessage.createdAt) }}</small>
          </span>
          <span class="chat-room-preview" :class="{ deleted: room.lastMessage?.deleted }">{{ preview(room) }}</span>
        </span>
        <span v-if="room.unreadCount" class="chat-unread">{{ room.unreadCount > 99 ? '99+' : room.unreadCount }}</span>
      </button>
    </li>
  </ul>
  <p v-else-if="!loading && !error && !missing" class="muted center">
    아직 주고받은 쪽지가 없습니다. 상대 프로필의 📩 버튼으로 보낼 수 있습니다.
  </p>

  <div class="center">
    <button v-if="nextCursor" class="btn" :disabled="loading" @click="load(false)">
      {{ loading ? '불러오는 중…' : '더 보기' }}
    </button>
  </div>
</template>
