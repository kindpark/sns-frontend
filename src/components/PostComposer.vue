<script setup lang="ts">
import { computed, ref } from 'vue'
import { postApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { Post } from '@/api/types'
import { IMAGE_TYPES, useImageInput } from '@/utils/useImageInput'

/**
 * 글쓰기 창. 이미지는 끌어다 놓기, 붙여넣기, 🖼 파일 고르기, 🔗 주소 입력으로 넣을 수 있다
 * (공통 로직은 utils/useImageInput). 게시글에는 이미지 주소(imageUrl) 하나만 저장된다.
 */
const emit = defineEmits<{ created: [post: Post] }>()

const MAX_URL = 255 // posts.image_url 컬럼 길이
const img = useImageInput({ maxUrl: MAX_URL })

const content = ref('')
const posting = ref(false)
const postError = ref('')
const error = computed(() => postError.value || img.error.value)
const showUrl = ref(false)
const urlInput = ref('')
const fileEl = ref<HTMLInputElement | null>(null)

function applyUrl() {
  if (img.setUrl(urlInput.value)) {
    urlInput.value = ''
    showUrl.value = false
  }
}

async function submit() {
  const text = content.value.trim()
  if (!text || posting.value || img.uploading.value) return
  posting.value = true
  postError.value = ''
  try {
    const { data } = await postApi.create(text, img.url.value ?? undefined)
    content.value = ''
    img.clear()
    emit('created', data)
  } catch (e) {
    postError.value = errorMessage(e)
  } finally {
    posting.value = false
  }
}
</script>

<template>
  <section class="card composer" :class="{ dragging: img.dragging.value }" v-on="img.dragHandlers">
    <form @submit.prevent="submit">
      <textarea v-model="content" rows="3" maxlength="5000" placeholder="무슨 일이 일어나고 있나요?" @paste="img.onPaste" />

      <div v-if="img.previewSrc.value" class="composer-image">
        <img :src="img.previewSrc.value" alt="첨부한 이미지 미리보기" referrerpolicy="no-referrer" />
        <button type="button" class="btn icon remove" aria-label="이미지 빼기" @click="img.clear">✕</button>
        <div
          v-if="img.uploading.value"
          class="upload-bar"
          role="progressbar"
          :aria-valuenow="img.progress.value"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <span :style="{ width: `${img.progress.value}%` }" />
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
          <input ref="fileEl" type="file" :accept="IMAGE_TYPES.join(',')" hidden @change="img.onPick" />
          <small class="muted">이미지를 끌어다 놓거나 붙여넣을 수 있어요</small>
        </div>
        <button class="btn primary" :disabled="posting || img.uploading.value || !content.trim()">
          {{ img.uploading.value ? '업로드 중…' : posting ? '게시 중…' : '게시' }}
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </form>

    <div v-if="img.dragging.value" class="drop-overlay" aria-hidden="true">여기에 이미지를 놓으세요</div>
  </section>
</template>
