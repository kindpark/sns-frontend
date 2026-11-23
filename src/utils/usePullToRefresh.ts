import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 당겨서 새로고침 (휴대폰). 화면 맨 위에서 아래로 길게 당겼다 놓으면 onRefresh 를 부른다.
 * 홈 화면 앱(PWA)에는 브라우저 새로고침 버튼이 없어서 직접 만든다.
 *  - 맨 위(scrollY 0)에서 시작한 손가락만 본다. 중간에서 당기는 건 평범한 스크롤
 *  - 옆으로 더 많이 움직이면(사진 넘기기 등) 무시
 *  - THRESHOLD 이상 당겼다 놓아야 새로고침. 덜 당기면 취소
 */
const THRESHOLD = 70
const MAX = 110

export function usePullToRefresh(onRefresh: () => Promise<unknown>) {
  const pull = ref(0) // 지금 당긴 거리(px, 저항을 줘서 손가락보다 덜 움직인다)
  const refreshing = ref(false)
  let startY: number | null = null
  let startX = 0

  function onStart(e: TouchEvent) {
    if (refreshing.value || window.scrollY > 0 || e.touches.length !== 1) {
      startY = null
      return
    }
    // 열린 대화상자(사진 크게 보기, 프로필 수정) 안에서는 하지 않는다
    if ((e.target as Element | null)?.closest?.('dialog')) {
      startY = null
      return
    }
    startY = e.touches[0].clientY
    startX = e.touches[0].clientX
  }
  function onMove(e: TouchEvent) {
    if (startY == null) return
    const dy = e.touches[0].clientY - startY
    const dx = Math.abs(e.touches[0].clientX - startX)
    if (dy <= 0 || dx > dy || window.scrollY > 0) {
      pull.value = 0
      return
    }
    pull.value = Math.min(MAX, dy * 0.5)
  }
  async function onEnd() {
    if (startY == null) return
    startY = null
    const ready = pull.value >= THRESHOLD
    pull.value = 0
    if (!ready || refreshing.value) return
    refreshing.value = true
    try {
      await onRefresh()
    } finally {
      refreshing.value = false
    }
  }

  onMounted(() => {
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('touchstart', onStart)
    window.removeEventListener('touchmove', onMove)
    window.removeEventListener('touchend', onEnd)
    window.removeEventListener('touchcancel', onEnd)
  })

  return { pull, refreshing, threshold: THRESHOLD }
}
