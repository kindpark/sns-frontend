import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

/**
 * 이미지 크게 보기. 어느 화면에서든 open(주소) 하면 App 에 하나만 있는 ImageViewer 가 띄운다.
 * 글의 이미지가 여러 장이면 openGallery(주소들, 시작 번호) 로 열고, ‹ › (또는 ← →) 로 넘긴다.
 * shape: 'round' 면 프로필 사진처럼 원으로 보여준다.
 */
export const useImageViewer = defineStore('imageViewer', () => {
  const list = ref<string[]>([])
  const index = ref(0)
  const alt = ref('')
  const shape = ref<'rect' | 'round'>('rect')

  const src = computed<string | null>(() => list.value[index.value] ?? null)
  const count = computed(() => list.value.length)
  const hasPrev = computed(() => index.value > 0)
  const hasNext = computed(() => index.value < list.value.length - 1)

  function openGallery(urls: string[], start = 0, opts: { alt?: string; shape?: 'rect' | 'round' } = {}) {
    const clean = urls.filter(Boolean)
    if (!clean.length) return
    list.value = clean
    index.value = Math.min(Math.max(start, 0), clean.length - 1)
    alt.value = opts.alt ?? ''
    shape.value = opts.shape ?? 'rect'
  }
  function open(url: string | null | undefined, opts: { alt?: string; shape?: 'rect' | 'round' } = {}) {
    if (url) openGallery([url], 0, opts)
  }
  function prev() {
    if (hasPrev.value) index.value--
  }
  function next() {
    if (hasNext.value) index.value++
  }
  function close() {
    list.value = []
    index.value = 0
  }
  return { src, index, count, hasPrev, hasNext, alt, shape, open, openGallery, prev, next, close }
})
