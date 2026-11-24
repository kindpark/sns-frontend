<script setup lang="ts">
import { computed, ref } from 'vue'
import { postApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { Post } from '@/api/types'
import { IMAGE_TYPES } from '@/utils/useImageInput'
import { useImageList } from '@/utils/useImageList'
import CharCount from '@/components/CharCount.vue'
import { MAX_POST_LENGTH } from '@/utils/post'

/**
 * 글쓰기 창. 이미지는 최대 4장 (API_SPEC §6.11). 끌어다 놓기, 붙여넣기, 🖼 파일 고르기(여러 개),
 * 🔗 주소 입력으로 넣을 수 있다 (공통 로직은 utils/useImageList). 장마다 따로 올린다.
 */
const emit = defineEmits<{ created: [post: Post] }>()

const MAX_IMAGES = 4
const MAX_URL = 255 // post_images.url 컬럼 길이
const imgs = useImageList({ max: MAX_IMAGES, maxUrl: MAX_URL })

const content = ref('')
const posting = ref(false)
const postError = ref('')
const error = computed(() => postError.value || imgs.error.value)
const showUrl = ref(false)
const urlInput = ref('')
const fileEl = ref<HTMLInputElement | null>(null)

function applyUrl() {
  if (imgs.addUrl(urlInput.value)) {
    urlInput.value = ''
    showUrl.value = false
  }
}

async function submit() {
  const text = content.value.trim()
  if (!text || posting.value || imgs.uploading.value) return
  posting.value = true
  postError.value = ''
  try {
    const { data } = await postApi.create(text, imgs.urls.value)
    content.value = ''
    imgs.clear()
    emit('created', data)
  } catch (e) {
    postError.value = errorMessage(e)
  } finally {
    posting.value = false
  }
}
</script>

<template>
  <section class="card composer" :class="{ dragging: imgs.dragging.value }" v-on="imgs.dragHandlers">
    <form @submit.prevent="submit">
      <textarea v-model="content" rows="3" :maxlength="MAX_POST_LENGTH" placeholder="무슨 일이 일어나고 있나요?" @paste="imgs.onPaste" />
      <CharCount :text="content" :max="MAX_POST_LENGTH" />

      <div v-if="imgs.items.value.length" class="composer-images" :class="`n${imgs.items.value.length}`">
        <div v-for="(it, i) in imgs.items.value" :key="it.key" class="composer-image">
          <img :src="it.preview ?? it.url ?? ''" :alt="`첨부한 이미지 ${i + 1}`" referrerpolicy="no-referrer" />
          <button type="button" class="btn icon remove" :aria-label="`이미지 ${i + 1} 빼기`" @click="imgs.remove(it.key)">✕</button>
          <div
            v-if="it.url == null"
            class="upload-bar"
            role="progressbar"
            :aria-valuenow="it.progress"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <span :style="{ width: `${it.progress}%` }" />
          </div>
        </div>
      </div>

      <div v-if="showUrl" class="row">
        <input v-model.trim="urlInput" type="url" :maxlength="MAX_URL" placeholder="https://… 이미지 주소" @keydown.enter.prevent="applyUrl" />
        <button type="button" class="btn" @click="applyUrl">추가</button>
      </div>

      <div class="row between">
        <div class="row composer-tools">
          <button
            type="button"
            class="btn ghost icon"
            :title="imgs.full.value ? `사진은 ${MAX_IMAGES}장까지` : '사진 올리기'"
            aria-label="사진 올리기"
            :disabled="imgs.full.value"
            @click="fileEl?.click()"
          >
            🖼
          </button>
          <button
            type="button"
            class="btn ghost icon"
            title="이미지 주소로 넣기"
            aria-label="이미지 주소로 넣기"
            :disabled="imgs.full.value"
            @click="showUrl = !showUrl"
          >
            🔗
          </button>
          <input ref="fileEl" type="file" multiple :accept="IMAGE_TYPES.join(',')" hidden @change="imgs.onPick" />
          <small class="muted">
            {{ imgs.items.value.length ? `${imgs.items.value.length}/${MAX_IMAGES}장` : `이미지를 끌어다 놓거나 붙여넣을 수 있어요 (최대 ${MAX_IMAGES}장)` }}
          </small>
        </div>
        <button class="btn primary" :disabled="posting || imgs.uploading.value || !content.trim()">
          {{ imgs.uploading.value ? '업로드 중…' : posting ? '게시 중…' : '게시' }}
        </button>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </form>

    <div v-if="imgs.dragging.value" class="drop-overlay" aria-hidden="true">여기에 이미지를 놓으세요</div>
  </section>
</template>
