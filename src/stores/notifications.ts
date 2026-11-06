import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { fetchEventSource } from '@microsoft/fetch-event-source'
import { useAuthStore } from './auth'
import type { AppNotification } from '@/api/types'

class FatalError extends Error {}

const MAX_ITEMS = 50

/**
 * SSE 구독. 브라우저 EventSource 는 Authorization 헤더를 못 보내므로 fetch 기반 구현을 사용한다.
 * 끊기면 라이브러리가 자동 재연결하고, 401 은 재시도하지 않는다.
 */
export const useNotificationStore = defineStore('notifications', () => {
  const items = ref<AppNotification[]>([])
  const connected = ref(false)
  const toast = ref<AppNotification | null>(null)
  let controller: AbortController | null = null
  let toastTimer: number | undefined

  const unreadCount = computed(() => items.value.filter((n) => !n.read).length)

  function push(n: AppNotification) {
    if (items.value.some((x) => x.id === n.id)) return
    items.value = [{ ...n, read: false }, ...items.value].slice(0, MAX_ITEMS)
    toast.value = n
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => (toast.value = null), 4000)
  }

  function start() {
    const auth = useAuthStore()
    if (controller || !auth.token) return
    controller = new AbortController()
    const token = auth.token

    fetchEventSource('/api/v1/notifications/subscribe', {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      openWhenHidden: true,
      async onopen(res) {
        if (res.ok) {
          connected.value = true
          return
        }
        if (res.status === 401) {
          auth.logout()
          throw new FatalError('unauthorized')
        }
        throw new Error(`SSE open failed: ${res.status}`) // 재시도
      },
      onmessage(ev) {
        if (ev.event !== 'notification' || !ev.data) return
        try {
          push(JSON.parse(ev.data) as AppNotification)
        } catch {
          /* 잘못된 페이로드는 무시 */
        }
      },
      onclose() {
        connected.value = false
        throw new Error('SSE closed') // 서버가 닫아도 재연결
      },
      onerror(err) {
        connected.value = false
        if (err instanceof FatalError) throw err // 재시도 중단
        return 3000 // 3초 후 재연결
      }
    }).catch(() => {
      connected.value = false
    })
  }

  function stop() {
    controller?.abort()
    controller = null
    connected.value = false
    items.value = []
    toast.value = null
  }

  function markAllRead() {
    items.value = items.value.map((n) => ({ ...n, read: true }))
  }

  return { items, connected, toast, unreadCount, start, stop, markAllRead }
})
