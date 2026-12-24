<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { chatApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { ChatMessage } from '@/api/types'
import CharCount from '@/components/CharCount.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chats'
import { useUserStore } from '@/stores/users'
import { parseServerDate } from '@/utils/format'

/** 서버 @Size(max = 2000) 와 같다 */
const MAX = 2000
/** 대화방을 보고 있는 동안 새 메시지를 다시 받는 간격 (실시간이 아니라서) */
const POLL_MS = 5_000
/** 상대 정보(이름·탈퇴 여부)를 다시 확인하는 간격. 메시지만큼 자주 볼 필요는 없다 */
const PEER_MS = 30_000
const UNREACHABLE = '쪽지 서비스에 연결할 수 없습니다.'

const props = defineProps<{ roomId: number; withId: number | null }>()

const router = useRouter()
const auth = useAuthStore()
const chats = useChatStore()
const users = useUserStore()

const byId = ref(new Map<number, ChatMessage>())
const olderCursor = ref<number | null>(null)
const loading = ref(false)
const loadingOlder = ref(false)
const error = ref('')
const notFound = ref(false)

const draft = ref('')
const sending = ref(false)
const sendError = ref('')

const editingId = ref<number | null>(null)
const editDraft = ref('')
const editBusy = ref(false)
const rowError = ref<Record<number, string>>({})

const log = ref<HTMLElement | null>(null)
let timer: number | undefined

const me = computed(() => auth.user?.id ?? null)

/** 오래된 것 → 최신 순 (화면 위 → 아래) */
const messages = computed(() => [...byId.value.values()].sort((a, b) => a.id - b.id))

/** 상대: 주소의 ?with= 를 먼저 쓰고, 없으면(직접 친 주소) 메시지에서 찾는다 */
const otherId = computed<number | null>(() => {
  if (props.withId) return props.withId
  return messages.value.find((m) => m.senderId !== me.value)?.senderId ?? null
})

/** 탈퇴한 상대. 대화는 남기고 보내기만 막는다 (서버도 403 CHAT_NOT_ALLOWED 로 막는다) */
const peerGone = computed(() => otherId.value != null && users.isGone(otherId.value))

/** 내가 보낸 마지막 메시지(삭제된 것 제외). 여기에만 "읽음" 을 붙인다 */
const myLastId = computed(() => {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    const m = messages.value[i]
    if (m.senderId === me.value && !m.deleted) return m.id
  }
  return null
})

function dayOf(m: ChatMessage) {
  return parseServerDate(m.createdAt).toLocaleDateString('ko-KR')
}
function timeOf(m: ChatMessage) {
  return parseServerDate(m.createdAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
}
/** 날짜가 바뀌는 첫 메시지 위에 날짜 줄을 넣는다 */
function startsDay(i: number) {
  return i === 0 || dayOf(messages.value[i]) !== dayOf(messages.value[i - 1])
}

function put(list: ChatMessage[]) {
  const next = new Map(byId.value)
  for (const m of list) next.set(m.id, m)
  byId.value = next
}

function nearBottom() {
  const el = log.value
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80
}
async function scrollToBottom() {
  await nextTick()
  if (log.value) log.value.scrollTop = log.value.scrollHeight
}

/**
 * 상대가 보낸 안 읽은 메시지가 있으면 읽음으로 바꾸고 상단 숫자를 다시 받는다.
 * 탭이 가려져 있으면 아직 본 게 아니므로 건너뛴다 (SSE 신호는 가려진 탭에도 온다). 돌아오면 onVisible 이 처리한다
 */
async function markReadIfNeeded() {
  if (document.visibilityState !== 'visible') return
  const hasUnread = messages.value.some((m) => m.senderId !== me.value && !m.read && !m.deleted)
  if (!hasUnread) return
  try {
    await chatApi.markRead(props.roomId)
    put(messages.value.filter((m) => m.senderId !== me.value && !m.read).map((m) => ({ ...m, read: true })))
    void chats.refreshUnread()
  } catch {
    /* 다음 주기에 다시 시도한다 */
  }
}

let peerCheckedAt = 0
/** 상대가 그사이 탈퇴하거나 이름을 바꿨는지 다시 확인한다. force 가 아니면 PEER_MS 에 한 번만 */
function refreshPeer(force: boolean) {
  const id = otherId.value
  if (id == null || (!force && Date.now() - peerCheckedAt < PEER_MS)) return
  peerCheckedAt = Date.now()
  void users.refresh([id])
}

/** 첫 페이지(최신 메시지들)를 받는다. 처음 열 때와 주기적 갱신에 같이 쓴다 */
async function loadLatest(first: boolean) {
  if (loading.value) return
  loading.value = true
  if (first) error.value = ''
  const stick = nearBottom()
  try {
    const { data } = await chatApi.messages(props.roomId, null)
    const before = byId.value.size
    put(data.messages)
    if (first) olderCursor.value = data.nextCursor
    notFound.value = false
    if (error.value === UNREACHABLE) error.value = '' // 다시 연결됐다
    if (first || (byId.value.size > before && stick)) await scrollToBottom()
    refreshPeer(false)
    await markReadIfNeeded()
  } catch (e) {
    // 같은 404 라도 경로가 연결되지 않은 것(프록시·게이트웨이 설정)과 방이 없는 것은 다르다
    if (isMissingApi(e)) error.value = UNREACHABLE
    else if (axiosStatus(e) === 404) notFound.value = true
    else if (first) error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}

async function loadOlder() {
  if (loadingOlder.value || olderCursor.value == null) return
  loadingOlder.value = true
  const el = log.value
  const prevHeight = el?.scrollHeight ?? 0
  try {
    const { data } = await chatApi.messages(props.roomId, olderCursor.value)
    put(data.messages)
    olderCursor.value = data.nextCursor
    // 위에 붙인 만큼 내려서 보던 자리를 유지한다
    await nextTick()
    if (el) el.scrollTop += el.scrollHeight - prevHeight
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loadingOlder.value = false
  }
}

function axiosStatus(e: unknown): number | undefined {
  return (e as { response?: { status?: number } })?.response?.status
}

const canSend = computed(() => draft.value.trim().length > 0 && draft.value.length <= MAX && !sending.value)

async function send() {
  if (!canSend.value) return
  const roomId = props.roomId
  const text = draft.value
  sending.value = true
  sendError.value = ''
  // 응답을 기다렸다 비우면 그사이 친 다음 글자까지 지워지므로 먼저 비운다
  draft.value = ''
  try {
    const { data } = await chatApi.send(roomId, text)
    if (roomId !== props.roomId) return // 보내는 사이 다른 방으로 옮겼다
    put([data])
    await scrollToBottom()
  } catch (e) {
    if (roomId !== props.roomId) return
    // 403 CHAT_NOT_ALLOWED: 상대가 나를 팔로우하지 않음. 쓴 글을 되돌려 놓고, 그사이 친 글은 뒤에 붙인다
    draft.value = draft.value ? `${text}\n${draft.value}` : text
    sendError.value = errorMessage(e)
    // 막힌 이유가 상대의 탈퇴일 수 있으니 바로 확인한다
    if (axiosStatus(e) === 403) refreshPeer(true)
  } finally {
    sending.value = false
  }
}

/** Enter 로 보내고 Shift+Enter 로 줄을 바꾼다. 한글 조합 중의 Enter 는 글자 확정이라 무시한다 */
function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
  e.preventDefault()
  void send()
}

/** 수정 칸이 생기면 바로 입력할 수 있게 포커스하고 커서를 끝으로 둔다 */
const vFocusEnd = {
  mounted(el: HTMLTextAreaElement) {
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }
}

function startEdit(m: ChatMessage) {
  editingId.value = m.id
  editDraft.value = m.content ?? ''
  delete rowError.value[m.id]
}
function cancelEdit() {
  editingId.value = null
  editDraft.value = ''
}
async function saveEdit(m: ChatMessage) {
  const text = editDraft.value
  if (!text.trim() || text.length > MAX || editBusy.value) return
  if (text === m.content) return cancelEdit()
  editBusy.value = true
  try {
    const { data } = await chatApi.update(m.id, text)
    put([data])
    cancelEdit()
  } catch (e) {
    rowError.value[m.id] = errorMessage(e)
  } finally {
    editBusy.value = false
  }
}
function onEditKeydown(e: KeyboardEvent, m: ChatMessage) {
  if (e.key === 'Escape') return cancelEdit()
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
  e.preventDefault()
  void saveEdit(m)
}

async function remove(m: ChatMessage) {
  if (!window.confirm('이 메시지를 삭제할까요? 상대 화면에는 "삭제된 메시지입니다" 로 보입니다.')) return
  try {
    await chatApi.remove(m.id)
    put([{ ...m, deleted: true, content: null }])
  } catch (e) {
    rowError.value[m.id] = errorMessage(e)
  }
}

function goBack() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'chats' })
}

function startPolling() {
  window.clearInterval(timer)
  timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') void loadLatest(false)
  }, POLL_MS)
}

watch(
  () => props.roomId,
  () => {
    byId.value = new Map()
    olderCursor.value = null
    notFound.value = false
    cancelEdit()
    draft.value = ''
    sendError.value = ''
    void loadLatest(true)
    startPolling()
  },
  { immediate: true }
)
// SSE 로 새 쪽지 신호가 오면 바로 다시 받는다 (다른 방 쪽지여도 요청 한 번이라 방 번호를 가리지 않는다)
watch(
  () => chats.incoming,
  () => void loadLatest(false)
)
watch(otherId, (id) => {
  if (id != null) refreshPeer(true)
}, { immediate: true })

/** 탭으로 돌아오면 폴링을 기다리지 않고 바로 다시 받고 읽음 처리한다 */
function onVisible() {
  if (document.visibilityState !== 'visible') return
  refreshPeer(true)
  void loadLatest(false)
}
document.addEventListener('visibilitychange', onVisible)
onBeforeUnmount(() => {
  window.clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)
})
</script>

<template>
  <div class="page-head">
    <button class="btn ghost icon" aria-label="뒤로" @click="goBack">←</button>
    <span v-if="otherId != null && peerGone" class="chat-peer">
      <UserAvatar :user-id="otherId" :size="32" />
      <span class="chat-peer-text">
        <strong>{{ users.name(otherId) }}</strong>
        <small class="muted">탈퇴한 사용자</small>
      </span>
    </span>
    <RouterLink v-else-if="otherId != null" :to="{ name: 'profile', params: { id: otherId } }" class="chat-peer">
      <UserAvatar :user-id="otherId" :size="32" />
      <span class="chat-peer-text">
        <strong>{{ users.name(otherId) }}</strong>
        <small class="muted">{{ users.handle(otherId) }}</small>
      </span>
    </RouterLink>
    <h2 v-else>대화</h2>
  </div>

  <p v-if="notFound" class="notice">대화방이 없거나 볼 수 없는 방입니다.</p>
  <p v-if="error" class="error">{{ error }}</p>

  <section v-if="!notFound" class="card chat">
    <div ref="log" class="chat-log">
      <div v-if="olderCursor != null" class="center">
        <button class="btn ghost" :disabled="loadingOlder" @click="loadOlder">
          {{ loadingOlder ? '불러오는 중…' : '이전 메시지 보기' }}
        </button>
      </div>
      <p v-if="!messages.length && !loading && !peerGone" class="muted center chat-empty">
        첫 메시지를 보내 보세요. 상대가 회원님을 팔로우하고 있어야 보낼 수 있습니다.
      </p>

      <template v-for="(m, i) in messages" :key="m.id">
        <div v-if="startsDay(i)" class="chat-day"><span>{{ dayOf(m) }}</span></div>
        <div class="chat-msg" :class="{ mine: m.senderId === me }">
          <div class="chat-bubble-row">
            <div v-if="m.senderId === me && !m.deleted && editingId !== m.id" class="chat-tools">
              <button class="btn ghost chat-tool" aria-label="메시지 수정" title="수정" @click="startEdit(m)">✎</button>
              <button class="btn ghost chat-tool" aria-label="메시지 삭제" title="삭제" @click="remove(m)">🗑</button>
            </div>

            <div v-if="editingId === m.id" class="chat-edit">
              <textarea
                v-model="editDraft"
                v-focus-end
                rows="2"
                :maxlength="MAX"
                aria-label="메시지 수정"
                @keydown="onEditKeydown($event, m)"
              />
              <div class="row end">
                <CharCount :text="editDraft" :max="MAX" />
                <button class="btn" @click="cancelEdit">취소</button>
                <button class="btn primary" :disabled="!editDraft.trim() || editBusy" @click="saveEdit(m)">저장</button>
              </div>
            </div>
            <p v-else class="chat-bubble" :class="{ deleted: m.deleted }">
              {{ m.deleted ? '삭제된 메시지입니다' : m.content }}
            </p>
          </div>
          <small class="chat-meta">
            {{ timeOf(m) }}
            <template v-if="m.id === myLastId && !m.deleted"> · {{ m.read ? '읽음' : '전송됨' }}</template>
          </small>
          <small v-if="rowError[m.id]" class="error">{{ rowError[m.id] }}</small>
        </div>
      </template>
    </div>

    <p v-if="peerGone" class="notice">탈퇴한 사용자와의 대화입니다. 지난 메시지는 볼 수 있지만 새로 보낼 수 없습니다.</p>
    <form v-else class="chat-compose" @submit.prevent="send">
      <textarea
        v-model="draft"
        rows="2"
        :maxlength="MAX"
        placeholder="메시지 입력 (Enter 보내기, Shift+Enter 줄바꿈)"
        aria-label="메시지 입력"
        @keydown="onKeydown"
      />
      <div class="row between">
        <small v-if="sendError" class="error">{{ sendError }}</small>
        <span v-else />
        <span class="row">
          <CharCount :text="draft" :max="MAX" />
          <button type="submit" class="btn primary" :disabled="!canSend">{{ sending ? '보내는 중…' : '보내기' }}</button>
        </span>
      </div>
    </form>
  </section>
</template>
