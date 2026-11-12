<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { imageApi, postApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { Post } from '@/api/types'

/**
 * 글쓰기 창. 이미지는 세 가지로 넣을 수 있다.
 *  1) 끌어다 놓기: 다른 웹페이지의 이미지 → 그 주소를 그대로 사용 (업로드 없음)
 *                  내 컴퓨터의 파일 → POST /images 로 올리고 받은 주소를 사용
 *  2) 붙여넣기(Ctrl+V): 복사한 이미지 파일 → 업로드
 *  3) 🖼 버튼으로 파일 고르기, 🔗 버튼으로 주소 직접 입력
 * 게시글에는 이미지 주소(imageUrl) 하나만 저장된다.
 */
const emit = defineEmits<{ created: [post: Post] }>()

const MAX_BYTES = 5 * 1024 * 1024
const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
const MAX_URL = 255 // posts.image_url 컬럼 길이

const content = ref('')
const imageUrl = ref<string | null>(null)
const localPreview = ref<string | null>(null) // 업로드 중 미리보기 (blob:)
const uploading = ref(false)
const progress = ref(0)
const posting = ref(false)
const error = ref('')
const showUrl = ref(false)
const urlInput = ref('')
const fileEl = ref<HTMLInputElement | null>(null)

const previewSrc = computed(() => localPreview.value ?? imageUrl.value)
let uploadSeq = 0

function clearPreview() {
  if (localPreview.value) URL.revokeObjectURL(localPreview.value)
  localPreview.value = null
}
onBeforeUnmount(clearPreview)

function clearImage() {
  uploadSeq++ // 진행 중인 업로드 결과는 버린다
  clearPreview()
  imageUrl.value = null
  uploading.value = false
  error.value = ''
}

function setUrl(raw: string): boolean {
  const url = raw.trim()
  if (!/^https?:\/\//i.test(url)) {
    error.value = '이미지 주소는 http:// 또는 https:// 로 시작해야 합니다.'
    return false
  }
  if (url.length > MAX_URL) {
    error.value = `이미지 주소가 너무 깁니다 (${MAX_URL}자 이하).`
    return false
  }
  clearImage()
  imageUrl.value = url
  return true
}

async function useFile(file: File) {
  error.value = ''
  if (!TYPES.includes(file.type)) {
    error.value = 'PNG, JPG, GIF, WEBP 이미지만 올릴 수 있습니다.'
    return
  }
  if (file.size > MAX_BYTES) {
    error.value = '이미지는 5MB 이하만 올릴 수 있습니다.'
    return
  }
  clearImage()
  const seq = ++uploadSeq
  localPreview.value = URL.createObjectURL(file)
  uploading.value = true
  progress.value = 0
  try {
    const { data } = await imageApi.upload(file, (p) => {
      if (seq === uploadSeq) progress.value = p
    })
    if (seq !== uploadSeq) return
    imageUrl.value = data.url
    clearPreview()
  } catch (e) {
    if (seq !== uploadSeq) return
    clearPreview()
    error.value = isMissingApi(e)
      ? '백엔드에 이미지 업로드 API(POST /images)가 아직 없습니다. 웹페이지의 이미지는 끌어다 놓으면 주소로 들어갑니다.'
      : errorMessage(e)
  } finally {
    if (seq === uploadSeq) uploading.value = false
  }
}

// ---- 끌어다 놓기 ----
// 안쪽 요소를 지날 때마다 enter/leave 가 번갈아 오므로 깊이를 세어 오버레이 깜빡임을 막는다
const dragDepth = ref(0)
const dragging = computed(() => dragDepth.value > 0)

function droppable(e: DragEvent): boolean {
  const types = e.dataTransfer?.types
  return !!types && (types.includes('Files') || types.includes('text/uri-list'))
}
function onDragEnter(e: DragEvent) {
  if (!droppable(e)) return
  e.preventDefault()
  dragDepth.value++
}
function onDragOver(e: DragEvent) {
  if (!droppable(e)) return
  e.preventDefault()
  e.dataTransfer!.dropEffect = 'copy'
}
function onDragLeave(e: DragEvent) {
  if (!droppable(e)) return
  dragDepth.value = Math.max(0, dragDepth.value - 1)
}

/** 웹페이지에서 끌어온 이미지의 주소. 링크(<a>)를 끌어온 경우는 이미지가 아니므로 거른다 */
function imageUrlFromDrop(dt: DataTransfer): string | null {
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

function onDrop(e: DragEvent) {
  if (!droppable(e)) return
  e.preventDefault()
  dragDepth.value = 0
  const dt = e.dataTransfer!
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
}

function onPaste(e: ClipboardEvent) {
  const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
  if (!file) return // 글자 붙여넣기는 그대로 둔다
  e.preventDefault()
  void useFile(file)
}

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // 같은 파일을 다시 골라도 change 가 오게
  if (file) void useFile(file)
}

function applyUrl() {
  if (setUrl(urlInput.value)) {
    urlInput.value = ''
    showUrl.value = false
  }
}

async function submit() {
  const text = content.value.trim()
  if (!text || posting.value || uploading.value) return
  posting.value = true
  error.value = ''
  try {
    const { data } = await postApi.create(text, imageUrl.value ?? undefined)
    content.value = ''
    clearImage()
    emit('created', data)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    posting.value = false
  }
}
</script>

<template>
  <section
    class="card composer"
    :class="{ dragging }"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <form @submit.prevent="submit">
      <textarea v-model="content" rows="3" maxlength="5000" placeholder="무슨 일이 일어나고 있나요?" @paste="onPaste" />

      <div v-if="previewSrc" class="composer-image">
        <img :src="previewSrc" alt="첨부한 이미지 미리보기" referrerpolicy="no-referrer" />
        <button type="button" class="btn icon remove" aria-label="이미지 빼기" @click="clearImage">✕</button>
        <div v-if="uploading" class="upload-bar" role="progressbar" :aria-valuenow="progress" aria-valuemin="0" aria-valuemax="100">
          <span :style="{ width: `${progress}%` }" />
        </div>
      </div>

      <div v-if="showUrl" class="row">
        <input v-model.trim="urlInput" type="url" :maxlength="MAX_URL" placeholder="https://… 이미지 주소" @keydown.enter.prevent="applyUrl" />
        <button type="button" class="btn" @click="applyUrl">추가</button>
      </div>

      <div class="row between">
        <div class="row composer-tools">
          <button type="button" class="btn ghost icon" title="사진 올리기" aria-label="사진 올리기" @click="fileEl?.click()">🖼</button>
          <button type="button" class="btn ghost icon" title="이미지 주소로 넣기" aria-label="이미지 주소로 넣기" @click="showUrl = !showUrl">🔗</button>
          <input ref="fileEl" type="file" :accept="TYPES.join(',')" hidden @change="onPick" />
          <small class="muted">이미지를 끌어다 놓거나 붙여넣을 수 있어요</small>
        </div>
        <button class="btn primary" :disabled="posting || uploading || !content.trim()">
          {{ uploading ? '업로드 중…' : posting ? '게시 중…' : '게시' }}
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </form>

    <div v-if="dragging" class="drop-overlay" aria-hidden="true">여기에 이미지를 놓으세요</div>
  </section>
</template>
