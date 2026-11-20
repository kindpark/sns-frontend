import { ref } from 'vue'
import { defineStore } from 'pinia'

/**
 * 이미지 크게 보기. 어느 화면에서든 open(주소) 하면 App 에 하나만 있는 ImageViewer 가 띄운다.
 * shape: 'round' 면 프로필 사진처럼 원으로 보여준다.
 */
export const useImageViewer = defineStore('imageViewer', () => {
  const src = ref<string | null>(null)
  const alt = ref('')
  const shape = ref<'rect' | 'round'>('rect')

  function open(url: string | null | undefined, opts: { alt?: string; shape?: 'rect' | 'round' } = {}) {
    if (!url) return
    src.value = url
    alt.value = opts.alt ?? ''
    shape.value = opts.shape ?? 'rect'
  }
  function close() {
    src.value = null
  }
  return { src, alt, shape, open, close }
})
