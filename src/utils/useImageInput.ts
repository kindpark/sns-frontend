import { computed, onBeforeUnmount, ref } from 'vue'
import { imageApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'

/**
 * 이미지 하나를 넣는 공통 로직. 글쓰기 창(게시글 이미지)과 프로필 수정(프로필·배경 사진)이 같이 쓴다.
 *  1) 끌어다 놓기: 다른 웹페이지의 이미지 → 그 주소를 그대로 사용 (업로드 없음)
 *                  내 컴퓨터의 파일 → POST /images 로 올리고 받은 주소를 사용
 *  2) 붙여넣기(Ctrl+V): 복사한 이미지 파일 → 업로드
 *  3) 파일 고르기(pick), 주소 직접 입력(setUrl)
 * 결과는 이미지 주소(url) 하나다.
 */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
const MAX_BYTES = 5 * 1024 * 1024
/** 직접 넣은 주소는 http(s), 업로드한 주소는 /api/v1/images/... (같은 출처) */
export const IMAGE_URL_RE = /^(https?:\/\/|\/api\/v1\/images\/)/i

/** 올릴 수 없는 파일이면 그 이유, 괜찮으면 null. 여러 장 입력(useImageList)도 같이 쓴다 */
export function imageFileError(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'PNG, JPG, GIF, WEBP 이미지만 올릴 수 있습니다.'
  if (file.size > MAX_BYTES) return '이미지는 5MB 이하만 올릴 수 있습니다.'
  return null
}

/** 쓸 수 없는 주소면 그 이유, 괜찮으면 null */
export function imageUrlError(u: string, maxUrl: number): string | null {
  if (!IMAGE_URL_RE.test(u)) return '이미지 주소는 http:// 또는 https:// 로 시작해야 합니다.'
  if (u.length > maxUrl) return `이미지 주소가 너무 깁니다 (${maxUrl}자 이하).`
  return null
}

export function uploadErrorMessage(e: unknown): string {
  return isMissingApi(e)
    ? '백엔드에 이미지 업로드 API(POST /images)가 아직 없습니다. 웹페이지의 이미지는 끌어다 놓으면 주소로 들어갑니다.'
    : errorMessage(e)
}

/** 웹페이지에서 끌어온 이미지의 주소. 링크(<a>)를 끌어온 경우는 이미지가 아니므로 거른다 */
export function imageUrlFromDrop(dt: DataTransfer): string | null {
  const html = dt.getData('text/html')
  if (html) {
    // DOMParser 로 만든 문서는 스크립트를 실행하거나 이미지를 불러오지 않는다
    const src = new DOMParser().parseFromString(html, 'text/html').querySelector('img')?.getAttribute('src')
    if (src && /^https?:\/\//i.test(src)) return src
  }
  const uri = dt
    .getData('text/uri-list')
    .split(/\r?\n/)
    .find((l) => l && !l.startsWith('#'))
    ?.trim()
  if (uri && /^https?:\/\/.+\.(png|jpe?g|gif|webp|avif|svg)(\?.*)?$/i.test(uri)) return uri
  return null
}

/** 끌어다 놓기 오버레이용. 안쪽 요소를 지날 때마다 enter/leave 가 번갈아 오므로 깊이를 센다 */
export function useDropZone(onDropData: (dt: DataTransfer) => void) {
  const dragDepth = ref(0)
  const dragging = computed(() => dragDepth.value > 0)
  function droppable(e: DragEvent): boolean {
    const types = e.dataTransfer?.types
    return !!types && (types.includes('Files') || types.includes('text/uri-list'))
  }
  return {
    dragging,
    dragHandlers: {
      dragenter(e: DragEvent) {
        if (!droppable(e)) return
        e.preventDefault()
        dragDepth.value++
      },
      dragover(e: DragEvent) {
        if (!droppable(e)) return
        e.preventDefault()
        e.dataTransfer!.dropEffect = 'copy'
      },
      dragleave(e: DragEvent) {
        if (!droppable(e)) return
        dragDepth.value = Math.max(0, dragDepth.value - 1)
      },
      drop(e: DragEvent) {
        if (!droppable(e)) return
        e.preventDefault()
        e.stopPropagation() // 프로필 창처럼 놓을 곳이 여러 개여도 한 곳에만 들어가게
        dragDepth.value = 0
        onDropData(e.dataTransfer!)
      }
    }
  }
}

export function useImageInput(opts: { maxUrl: number; initial?: string | null }) {
  const url = ref<string | null>(opts.initial ?? null)
  const localPreview = ref<string | null>(null) // 업로드 중 미리보기 (blob:)
  const uploading = ref(false)
  const progress = ref(0)
  const error = ref('')
  const previewSrc = computed(() => localPreview.value ?? url.value)
  let seq = 0

  function clearPreview() {
    if (localPreview.value) URL.revokeObjectURL(localPreview.value)
    localPreview.value = null
  }
  onBeforeUnmount(clearPreview)

  function clear() {
    seq++ // 진행 중인 업로드 결과는 버린다
    clearPreview()
    url.value = null
    uploading.value = false
    error.value = ''
  }

  function setUrl(raw: string): boolean {
    const u = raw.trim()
    if (!u) {
      clear()
      return true
    }
    const bad = imageUrlError(u, opts.maxUrl)
    if (bad) {
      error.value = bad
      return false
    }
    clear()
    url.value = u
    return true
  }

  async function useFile(file: File) {
    error.value = ''
    const bad = imageFileError(file)
    if (bad) {
      error.value = bad
      return
    }
    clear()
    const mine = ++seq
    localPreview.value = URL.createObjectURL(file)
    uploading.value = true
    progress.value = 0
    try {
      const { data } = await imageApi.upload(file, (p) => {
        if (mine === seq) progress.value = p
      })
      if (mine !== seq) return
      url.value = data.url
      clearPreview()
    } catch (e) {
      if (mine !== seq) return
      clearPreview()
      error.value = uploadErrorMessage(e)
    } finally {
      if (mine === seq) uploading.value = false
    }
  }

  const drop = useDropZone((dt) => {
    const webUrl = imageUrlFromDrop(dt)
    if (webUrl) {
      setUrl(webUrl)
      return
    }
    const file = [...dt.files].find((f) => f.type.startsWith('image/'))
    if (file) {
      void useFile(file)
      return
    }
    error.value = '이미지만 넣을 수 있습니다.'
  })

  /** 붙여넣기: 이미지 파일이면 업로드하고 true, 글자면 그대로 두고 false */
  function onPaste(e: ClipboardEvent): boolean {
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
    if (!file) return false
    e.preventDefault()
    void useFile(file)
    return true
  }

  /** <input type="file"> 의 change 에 연결 */
  function onPick(e: Event) {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = '' // 같은 파일을 다시 골라도 change 가 오게
    if (file) void useFile(file)
  }

  return {
    url,
    previewSrc,
    uploading,
    progress,
    error,
    dragging: drop.dragging,
    clear,
    setUrl,
    useFile,
    onPick,
    onPaste,
    dragHandlers: drop.dragHandlers
  }
}
