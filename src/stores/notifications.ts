import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { fetchEventSource } from '@microsoft/fetch-event-source'
import { notificationApi } from '@/api'
import { refreshSession } from '@/api/http'
import type { RouteLocationRaw } from 'vue-router'
import router from '@/router'
import { useAuthStore } from './auth'
import { useChatStore } from './chats'
import { useUserStore } from './users'
import type { AppNotification } from '@/api/types'

class FatalError extends Error {}

const MAX_ITEMS = 200
/** 서버 ping 은 15초마다 온다. 세 번 연속 안 오면 끊긴 것으로 본다 */
const SILENCE_MS = 45_000

/**
 * 알림 (API_SPEC §13).
 *  - 접속하면 지난 알림을 목록 API 로 먼저 불러오고, 그다음 SSE 로 새 알림을 실시간으로 받는다
 *    (SSE 는 연결이 끊긴 동안 온 알림을 다시 보내 주지 않으므로, 다시 연결될 때마다 목록을 새로 받는다)
 *  - 문구는 서버가 주지 않는다. type 과 보낸 사람의 현재 닉네임으로 여기서 만든다
 *  - 인증은 쿠키. 401 이면 로그아웃, 404 등 4xx 는 알림 서비스가 없다고 보고 재시도하지 않는다 (429 만 재시도)
 */
export const useNotificationStore = defineStore('notifications', () => {
  const users = useUserStore()
  const items = ref<AppNotification[]>([])
  const nextCursor = ref<number | null>(null)
  const serverUnread = ref(0)
  const connected = ref(false)
  const available = ref(true) // 알림 서비스가 있는지 (목록 API 가 404 면 false)
  /** 화면 아래에 잠깐 뜨는 안내. 누르면 to 로 간다 (활동 알림과 새 쪽지가 같이 쓴다) */
  const toast = ref<{ text: string; to: RouteLocationRaw } | null>(null)
  const loadingMore = ref(false)
  let controller: AbortController | null = null
  /** SSE 가 401 로 refresh 를 한 번 시도했는지. 연결에 성공하면 다시 false */
  let sseRefreshed = false
  let toastTimer: number | undefined
  let silenceTimer: number | undefined
  /** 서버가 ping 을 보내는지. ping 이 없는 예전 서버에서 45초마다 재연결하지 않게, 한 번 받은 뒤부터 감시한다 */
  let pingSupported = false

  const unreadCount = computed(() => serverUnread.value)

  /** 알림에 보여 줄 사람. 행동한 사람이 없는 알림(가입인사)은 받는 사람 = 나 */
  function actorOf(n: AppNotification): number | null {
    return n.actorId ?? useAuthStore().user?.id ?? null
  }

  function messageOf(n: AppNotification) {
    const actor = actorOf(n)
    const who = actor != null ? users.name(actor) : '회원'
    switch (n.type) {
      case 'follow.created':
        return `${who}님이 회원님을 팔로우했습니다.`
      case 'reply.created':
        return `${who}님이 회원님의 글에 답글을 남겼습니다.`
      case 'like.created':
        return `${who}님이 회원님의 글을 마음에 들어 합니다.`
      case 'repost.created':
        return `${who}님이 회원님의 글을 재게시했습니다.`
      case 'quote.created':
        // postId 는 새 인용 글이라 누르면 인용 글로 간다 (§9.2)
        return `${who}님이 회원님의 글을 인용했습니다.`
      case 'user.created':
        return `${who}님! 가입을 환영합니다.`
      default:
        return `${who}님의 새 활동이 있습니다.`
    }
  }

  /** 알림을 누르면 갈 곳: 글이 있으면 그 글, 아니면 그 사람 프로필 (가입인사는 내 프로필), 둘 다 없으면 피드 */
  function targetOf(n: AppNotification) {
    if (n.postId != null) return { name: 'post', params: { id: n.postId } }
    const actor = actorOf(n)
    return actor != null ? { name: 'profile', params: { id: actor } } : { name: 'feed' }
  }

  function merge(list: AppNotification[]) {
    const seen = new Set(items.value.map((x) => x.id))
    const added = list.filter((x) => !seen.has(x.id))
    items.value = [...items.value, ...added].sort((a, b) => b.id - a.id).slice(0, MAX_ITEMS)
  }

  /** 첫 페이지 + 안 읽은 개수를 서버에서 다시 받는다 (접속·재접속 때) */
  async function refresh() {
    try {
      const [{ data: page }, { data: count }] = await Promise.all([
        notificationApi.list(null),
        notificationApi.unreadCount()
      ])
      available.value = true
      // 닉네임을 못 받아도 목록은 보여 준다 (문구는 "사용자 #id" 로 나온다)
      await users.ensure(page.notifications.map(actorOf)).catch(() => {})
      items.value = []
      merge(page.notifications)
      nextCursor.value = page.nextCursor
      serverUnread.value = count.count
    } catch {
      // 404(서비스 없음) 등은 SSE 쪽에서 판단한다. 목록을 못 받아도 실시간 알림은 받을 수 있다
    }
  }

  async function loadMore() {
    if (loadingMore.value || nextCursor.value == null) return
    loadingMore.value = true
    try {
      const { data } = await notificationApi.list(nextCursor.value)
      await users.ensure(data.notifications.map(actorOf))
      merge(data.notifications)
      nextCursor.value = data.nextCursor
    } finally {
      loadingMore.value = false
    }
  }

  async function push(n: AppNotification) {
    if (items.value.some((x) => x.id === n.id)) return
    await users.ensure([actorOf(n)]) // 닉네임을 먼저 받아 두어야 토스트 문구가 바로 맞다
    merge([n])
    if (!n.read) serverUnread.value += 1
    showToast(messageOf(n), targetOf(n))
  }

  function showToast(text: string, to: RouteLocationRaw) {
    toast.value = { text, to }
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => (toast.value = null), 4000)
  }

  function dismissToast() {
    window.clearTimeout(toastTimer)
    toast.value = null
  }

  /**
   * 새 쪽지 신호 (SSE event: dm). 인스타·메신저처럼 벨 목록에는 남기지 않고
   * 쪽지 배지·열린 쪽지 화면만 다시 받고 토스트를 띄운다.
   * data: { actorId: 보낸 사람, roomId: 방 } (없어도 동작한다: 토스트 문구가 "새 쪽지" 로, 누르면 쪽지 목록으로)
   */
  async function pushDm(raw: string) {
    useChatStore().onIncoming()
    let data: { 
      actorId?: number | null;
       roomId?: number | null;
      content?: string | null } = {}
    try {
      data = raw ? JSON.parse(raw) : {}
    } catch {
      /* 내용이 깨져도 신호로는 쓴다 */
    }
    const { actorId, roomId, content } = data
    // 그 방을 보고 있으면 대화창에 바로 나타나니 토스트는 띄우지 않는다
    const current = router.currentRoute.value
    if (roomId != null && current.name === 'chat-room' && Number(current.params.roomId) === roomId) return
    if (actorId != null) await users.ensure([actorId])
    const name = actorId != null ? users.name(actorId) : null 
    const text = name && content
    ? `${name}: ${content}`
  : name ? `${name}님이 쪽지를 보냈습니다.` 
  : '새 쪽지가 도착했습니다.'
    const to: RouteLocationRaw =
      roomId != null
        ? { name: 'chat-room', params: { roomId }, query: actorId != null ? { with: actorId } : {} }
        : { name: 'chats' }
    showToast(text, to)
  }

  /** 무엇이든 받을 때마다 다시 잰다. 조용히 끊긴 연결은 onclose·onerror 가 안 불려서 시간으로만 알 수 있다 */
  function watchSilence() {
    window.clearTimeout(silenceTimer)
    if (!pingSupported) return
    silenceTimer = window.setTimeout(() => {
      controller?.abort()
      controller = null
      connected.value = false
      start()
    }, SILENCE_MS)
  }

  function start() {
    const auth = useAuthStore()
    if (controller || !auth.isAuthenticated) return
    controller = new AbortController()

    // 지난 알림은 SSE 연결과 상관없이 바로 불러온다.
    // (서버가 첫 이벤트를 보내기 전까지 SSE 응답 헤더가 오지 않아 onopen 이 늦어질 수 있다.
    //  onopen 에서만 불러오면 새로고침 직후 목록이 비어 보인다)
    void refresh()

    fetchEventSource('/api/v1/notifications/subscribe', {
      credentials: 'same-origin',
      signal: controller.signal,
      openWhenHidden: true,
      async onopen(res) {
        if (res.ok) {
          sseRefreshed = false
          connected.value = true
          available.value = true
          watchSilence()
          void refresh() // 끊긴 사이에 온 알림을 채운다
          return
        }
        if (res.status === 401) {
          // SSE 는 axios 를 안 타서 인터셉터의 refresh 가 없다. 여기서 직접 한 번 시도하고,
          // 성공하면 일반 에러로 던져 onerror 의 재연결(3초 후)이 새 쿠키로 다시 연다
          // refresh 직후에도 401 이면(알림 서버가 새 토큰을 못 읽는 등) 무한 재시도하지 않게 한 번만 한다
          if (!sseRefreshed) {
            const result = await refreshSession()
            if (result.status === 'ok') {
              sseRefreshed = true
              throw new Error('SSE access expired, refreshed')
            }
            // 토큰 저장소 일시 장애(503 등): 로그아웃하지 않고 3초 뒤 다시 연결해 본다
            if (result.status === 'unavailable') throw new Error('SSE refresh unavailable, retry')
          }
          auth.clear()
          throw new FatalError('unauthorized')
        }
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          available.value = false
          throw new FatalError(`SSE unavailable: ${res.status}`)
        }
        throw new Error(`SSE open failed: ${res.status}`) // 5xx·네트워크 오류는 재시도
      },
      onmessage(ev) {
        if (ev.event === 'ping') pingSupported = true
        watchSilence()
        if (ev.event === 'dm') {
          void pushDm(ev.data)
          return
        }
        if (ev.event !== 'notification' || !ev.data) return
        try {
          void push(JSON.parse(ev.data) as AppNotification)
        } catch {
          /* 잘못된 페이로드는 무시 */
        }
      },
      onclose() {
        window.clearTimeout(silenceTimer)
        connected.value = false
        throw new Error('SSE closed') // 서버가 닫아도 재연결
      },
      onerror(err) {
        window.clearTimeout(silenceTimer)
        connected.value = false
        if (err instanceof FatalError) throw err // 재시도 중단
        return 3000 // 3초 후 재연결
      }
    }).catch(() => {
      connected.value = false
    })
  }

  function stop() {
    window.clearTimeout(silenceTimer)
    controller?.abort()
    controller = null
    connected.value = false
    items.value = []
    nextCursor.value = null
    serverUnread.value = 0
    toast.value = null
  }

  /** 알림 창을 열면 모두 읽음 (X 와 같음). 화면은 바로 바꾸고 서버에는 저장만 요청한다 */
  function markAllRead() {
    if (!serverUnread.value && items.value.every((n) => n.read)) return
    items.value = items.value.map((n) => ({ ...n, read: true }))
    serverUnread.value = 0
    notificationApi.readAll().catch(() => {
      /* 저장에 실패해도 다음 접속 때 서버 값으로 다시 맞춰진다 */
    })
  }

  return {
    items,
    nextCursor,
    loadingMore,
    connected,
    available,
    toast,
    dismissToast,
    unreadCount,
    actorOf,
    messageOf,
    targetOf,
    start,
    stop,
    loadMore,
    markAllRead
  }
})
