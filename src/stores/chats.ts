import { ref } from 'vue'
import { defineStore } from 'pinia'
import { chatApi } from '@/api'
import { isMissingApi } from '@/api/http'

/** 안 읽은 쪽지 수를 다시 받는 간격. 쪽지는 실시간이 아니라(§15.0) 주기적으로 묻는다 */
const POLL_MS = 30_000

/**
 * 쪽지 공통 상태: 상단 아이콘의 안 읽은 수.
 * 방 목록·대화 내용은 화면마다 따로 받는다 (다른 화면과 나눠 쓸 일이 없어서).
 */
export const useChatStore = defineStore('chats', () => {
  const unread = ref(0)
  /**
   * SSE 로 새 쪽지 신호(event: dm)가 올 때마다 1씩 오른다.
   * 열려 있는 쪽지 화면이 이 값을 지켜보다가 폴링을 기다리지 않고 바로 다시 받는다
   */
  const incoming = ref(0)
  /** chat-service 가 있는지. 404(라우팅 없음)면 아이콘의 숫자를 더 묻지 않는다 */
  const available = ref(true)
  let timer: number | undefined

  async function refreshUnread() {
    if (!available.value) return
    try {
      const { data } = await chatApi.unreadCount()
      unread.value = data.count
    } catch (e) {
      if (isMissingApi(e)) available.value = false
      // 그 밖의 실패(503 등)는 다음 주기에 다시 묻는다
    }
  }

  /** 탭으로 돌아오면 바로 한 번 더 묻는다 (보던 사이에 온 쪽지) */
  function onVisible() {
    if (document.visibilityState === 'visible') void refreshUnread()
  }

  function start() {
    if (timer !== undefined) return
    available.value = true
    void refreshUnread()
    timer = window.setInterval(() => void refreshUnread(), POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
  }

  /** 새 쪽지가 왔다는 신호 (notifications 스토어가 SSE 에서 받아 부른다) */
  function onIncoming() {
    incoming.value += 1
    void refreshUnread()
  }

  function stop() {
    window.clearInterval(timer)
    timer = undefined
    document.removeEventListener('visibilitychange', onVisible)
    unread.value = 0
  }

  return { unread, incoming, available, start, stop, refreshUnread, onIncoming }
})
