import { computed, onBeforeUnmount, ref } from 'vue'
import { imageApi } from '@/api'
import { imageFileError, imageUrlError, imageUrlFromDrop, uploadErrorMessage, useDropZone } from '@/utils/useImageInput'

/**
 * 이미지 여러 장 (글쓰기 창, API_SPEC §6.11). 넣는 방법은 useImageInput 과 같다:
 * 끌어다 놓기(여러 파일 한 번에), 붙여넣기, 파일 고르기(여러 개 선택), 주소 입력.
 * 장마다 따로 POST /images 로 올리고, 다 올라가면 urls 가 서버에 보낼 imageUrls 가 된다.
 */
export interface ImageItem {
  key: number
  /** 올린 뒤의 주소. 올리는 중이면 null */
  url: string | null
  /** 올리는 중 미리보기 (blob:) */
  preview: string | null
  progress: number
}

export function useImageList(opts: { max: number; maxUrl: number }) {
  const items = ref<ImageItem[]>([])
  const error = ref('')
  let nextKey = 0

  const uploading = computed(() => items.value.some((i) => i.url == null))
  const full = computed(() => items.value.length >= opts.max)
  const left = computed(() => opts.max - items.value.length)
  /** 서버에 보낼 순서대로의 주소. 올리는 중인 장은 빠진다 (게시 버튼은 uploading 동안 막혀 있다) */
  const urls = computed(() => items.value.flatMap((i) => (i.url ? [i.url] : [])))

  function find(key: number) {
    return items.value.find((i) => i.key === key)
  }
  function revoke(i: ImageItem) {
    if (i.preview) URL.revokeObjectURL(i.preview)
    i.preview = null
  }

  function tooMany(n: number): boolean {
    if (n <= left.value) return false
    error.value = `이미지는 ${opts.max}장까지 넣을 수 있습니다.`
    return true
  }

  function addUrl(raw: string): boolean {
    const u = raw.trim()
    if (!u) return true
    error.value = ''
    const bad = imageUrlError(u, opts.maxUrl)
    if (bad) {
      error.value = bad
      return false
    }
    if (tooMany(1)) return false
    items.value.push({ key: nextKey++, url: u, preview: null, progress: 100 })
    return true
  }

  async function upload(file: File) {
    const key = nextKey++
    items.value.push({ key, url: null, preview: URL.createObjectURL(file), progress: 0 })
    try {
      const { data } = await imageApi.upload(file, (p) => {
        const it = find(key)
        if (it) it.progress = p
      })
      const it = find(key)
      if (!it) return // 올리는 중에 뺐다
      it.url = data.url
      revoke(it)
    } catch (e) {
      const it = find(key)
      if (!it) return
      revoke(it)
      items.value = items.value.filter((i) => i.key !== key)
      error.value = uploadErrorMessage(e)
    }
  }

  function addFiles(files: File[]) {
    error.value = ''
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (!images.length) {
      if (files.length) error.value = '이미지만 넣을 수 있습니다.'
      return
    }
    for (const f of images) {
      const bad = imageFileError(f)
      if (bad) {
        error.value = bad
        return
      }
    }
    if (tooMany(images.length)) return
    for (const f of images) void upload(f)
  }

  function remove(key: number) {
    const it = find(key)
    if (it) revoke(it)
    items.value = items.value.filter((i) => i.key !== key)
    error.value = ''
  }

  function clear() {
    items.value.forEach(revoke)
    items.value = []
    error.value = ''
  }

  /** 이미 올라가 있는 주소들로 다시 시작한다 (글 수정 창을 열 때) */
  function reset(urls: string[]) {
    clear()
    items.value = urls.slice(0, opts.max).map((url) => ({ key: nextKey++, url, preview: null, progress: 100 }))
  }
  onBeforeUnmount(() => items.value.forEach(revoke))

  const drop = useDropZone((dt) => {
    const webUrl = imageUrlFromDrop(dt)
    if (webUrl) {
      addUrl(webUrl)
      return
    }
    addFiles([...dt.files])
  })

  /** 붙여넣기: 이미지 파일이면 올리고 true, 글자면 그대로 두고 false */
  function onPaste(e: ClipboardEvent): boolean {
    const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
    if (!files.length) return false
    e.preventDefault()
    addFiles(files)
    return true
  }

  /** <input type="file" multiple> 의 change 에 연결 */
  function onPick(e: Event) {
    const input = e.target as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = '' // 같은 파일을 다시 골라도 change 가 오게
    addFiles(files)
  }

  return {
    items,
    urls,
    uploading,
    full,
    left,
    error,
    dragging: drop.dragging,
    dragHandlers: drop.dragHandlers,
    addUrl,
    remove,
    clear,
    reset,
    onPaste,
    onPick
  }
}
