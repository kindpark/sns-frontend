<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useImageViewer } from '@/stores/imageViewer'

/**
 * 이미지 크게 보기 창. App 에 하나만 두고 useImageViewer().open(주소) 로 띄운다.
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
  // 이미지 자체를 누른 경우는 닫지 않는다
  if (!(e.target as HTMLElement).closest('img, .viewer-close')) viewer.close()
}
</script>

<template>
  <dialog ref="dlg" class="viewer" aria-label="이미지 크게 보기" @close="viewer.close()" @click="onBackdrop">
    <button type="button" class="viewer-close" aria-label="닫기" @click="viewer.close()">✕</button>
    <template v-if="viewer.src">
      <img
        v-if="!broken"
        :src="viewer.src"
        :alt="viewer.alt"
        :class="{ round: viewer.shape === 'round' }"
        referrerpolicy="no-referrer"
        @error="broken = true"
      />
      <p v-else class="viewer-broken">이미지를 불러오지 못했습니다.</p>
    </template>
  </dialog>
</template>
