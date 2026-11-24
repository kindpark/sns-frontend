<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { postApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { Post } from '@/api/types'
import QuotedPostBox from '@/components/QuotedPostBox.vue'
import CharCount from '@/components/CharCount.vue'
import { MAX_POST_LENGTH } from '@/utils/post'

/**
 * 인용하기 창 (§6.10). 내 글을 쓰고 아래에 원글 상자를 붙여 POST /posts/{id}/quotes 로 보낸다.
 * 인용은 새 게시글이므로 응답(새 글)을 quoted 이벤트로 넘긴다.
 */
const props = defineProps<{ post: Post }>()
const emit = defineEmits<{ close: []; quoted: [created: Post] }>()

const dlg = ref<HTMLDialogElement | null>(null)
const textEl = ref<HTMLTextAreaElement | null>(null)
onMounted(() => {
  dlg.value?.showModal()
  textEl.value?.focus()
})

const content = ref('')
const posting = ref(false)
const error = ref('')
const canPost = computed(() => !posting.value && content.value.trim().length > 0)

async function submit() {
  if (!canPost.value) return
  posting.value = true
  error.value = ''
  try {
    const { data } = await postApi.quote(props.post.id, content.value.trim())
    emit('quoted', data)
    close()
  } catch (e) {
    error.value = isMissingApi(e)
      ? '백엔드에 인용 API(POST /posts/{id}/quotes)가 아직 없습니다.'
      : errorMessage(e)
  } finally {
    posting.value = false
  }
}

function close() {
  dlg.value?.close() // 네이티브 close 이벤트가 emit('close') 를 부른다 (Esc 로 닫아도 같음)
}
function onBackdrop(e: MouseEvent) {
  if (e.target === dlg.value) close()
}
</script>

<template>
  <dialog ref="dlg" class="dialog" aria-labelledby="quote-title" @close="emit('close')" @click="onBackdrop">
    <form class="dialog-body" @submit.prevent="submit">
      <div class="dialog-head">
        <button type="button" class="btn ghost icon" aria-label="닫기" @click="close">✕</button>
        <h2 id="quote-title">인용하기</h2>
        <button class="btn primary" :disabled="!canPost">{{ posting ? '게시 중…' : '게시' }}</button>
      </div>
      <textarea
        ref="textEl"
        v-model="content"
        rows="3"
        :maxlength="MAX_POST_LENGTH"
        placeholder="의견을 덧붙이세요"
        @keydown.ctrl.enter.prevent="submit"
        @keydown.meta.enter.prevent="submit"
      />
      <CharCount :text="content" :max="MAX_POST_LENGTH" />
      <QuotedPostBox :quote-id="post.id" :post="post" nolink />
      <p v-if="error" class="error">{{ error }}</p>
    </form>
  </dialog>
</template>
