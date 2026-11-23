<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useImageViewer } from '@/stores/imageViewer'

/**
 * 이미지 크게 보기 창. App 에 하나만 두고 useImageViewer().open(주소) / openGallery(주소들, 번호) 로 띄운다.
 * 여러 장이면 ‹ › 버튼, 키보드 ← →, 휴대폰에서는 좌우로 밀어서 넘긴다.
 * 닫기: ✕ 버튼, 바깥(어두운 곳) 클릭, Esc. 다른 화면으로 이동해도 닫힌다.
 */
const viewer = useImageViewer()
const route = useRoute()
const dlg = ref<HTMLDialogElement | null>(null)
const broken = ref(false)

watch(
  () => viewer.src,
  async (src) => {
    broken.value = false
    await nextTick()
    if (src && !dlg.value?.open) dlg.value?.showModal()
    if (!src && dlg.value?.open) dlg.value.close()
  }
)
watch(() => route.fullPath, () => viewer.close())

function onBackdrop(e: MouseEvent) {
  // 이미지나 버튼을 누른 경우는 닫지 않는다
  if (!(e.target as HTMLElement).closest('img, button')) viewer.close()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    viewer.prev()
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    viewer.next()
  }
}

// 휴대폰: 좌우로 50px 넘게 밀면 넘긴다 (위아래로 더 많이 움직였으면 스크롤로 본다)
let startX = 0
let startY = 0
function onTouchStart(e: TouchEvent) {
  startX = e.touches[0].clientX
  startY = e.touches[0].clientY
}
function onTouchEnd(e: TouchEvent) {
  const dx = e.changedTouches[0].clientX - startX
  const dy = e.changedTouches[0].clientY - startY
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return
  if (dx < 0) viewer.next()
  else viewer.prev()
}
</script>

<template>
  <dialog
    ref="dlg"
    class="viewer"
    aria-label="이미지 크게 보기"
    @close="viewer.close()"
    @click="onBackdrop"
    @keydown="onKey"
    @touchstart.passive="onTouchStart"
    @touchend="onTouchEnd"
  >
    <button type="button" class="viewer-close" aria-label="닫기" @click="viewer.close()">✕</button>
    <template v-if="viewer.src">
      <img
        v-if="!broken"
        :key="viewer.src"
        :src="viewer.src"
        :alt="viewer.alt"
        :class="{ round: viewer.shape === 'round' }"
        referrerpolicy="no-referrer"
        @error="broken = true"
      />
      <p v-else class="viewer-broken">이미지를 불러오지 못했습니다.</p>
    </template>
    <template v-if="viewer.count > 1">
      <button type="button" class="viewer-nav prev" aria-label="이전 사진" :disabled="!viewer.hasPrev" @click="viewer.prev()">‹</button>
      <button type="button" class="viewer-nav next" aria-label="다음 사진" :disabled="!viewer.hasNext" @click="viewer.next()">›</button>
      <p class="viewer-count" aria-live="polite">{{ viewer.index + 1 }} / {{ viewer.count }}</p>
    </template>
  </dialog>
</template>
