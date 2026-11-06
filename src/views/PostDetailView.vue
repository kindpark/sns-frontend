<script setup lang="ts">
import { onMounted, watch, ref } from 'vue'
import { postApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { CommentItem, Post } from '@/api/types'
import PostCard from '@/components/PostCard.vue'
import { useUserStore } from '@/stores/users'
import { timeAgo } from '@/utils/format'

const props = defineProps<{ id: number }>()
const users = useUserStore()
const post = ref<Post | null>(null)
const error = ref('')
const card = ref<InstanceType<typeof PostCard> | null>(null)

const comments = ref<CommentItem[]>([])
const nextCursor = ref<number | null>(null)
const loadingComments = ref(false)

const text = ref('')
const sending = ref(false)
const commentError = ref('')

async function loadComments() {
  if (loadingComments.value) return
  loadingComments.value = true
  try {
    const { data } = await postApi.comments(props.id, nextCursor.value)
    await users.ensure(data.comments.map((c) => c.userId))
    comments.value = [...comments.value, ...data.comments]
    nextCursor.value = data.nextCursor
  } catch (e) {
    commentError.value = errorMessage(e)
  } finally {
    loadingComments.value = false
  }
}

const load = async (newId: number) => {
    // 새로운 글을 불러오기 전, 이전 데이터가 남아 섞이지 않도록 초기화
  post.value = null
  comments.value = []
  nextCursor.value = null
  error.value = ''

  // props.id가 없을 경우 API 요청을 보내지 않도록 예외 처리
  if (!newId) return
  try {
    const { data } = await postApi.get(props.id)
    await users.ensure([data.userId])
    post.value = data
    await loadComments()
  } catch (e) {
    error.value = errorMessage(e)
  }
}

watch(() => props.id, (newId) =>{
  load(newId)
}, {immediate: true})

async function submit() {
  if (!text.value.trim()) return
  sending.value = true
  commentError.value = ''
  try {
    const { data } = await postApi.comment(props.id, text.value.trim())
    await users.ensure([data.userId])
    // 마지막 페이지까지 다 불러온 상태라면 바로 이어 붙이고, 아니면 '더 보기'로 이어서 보게 둔다
    if (nextCursor.value === null) {
      comments.value.push(data)
    }
    card.value?.bumpComment()
    text.value = ''
  } catch (e) {
    commentError.value = errorMessage(e)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <RouterLink to="/" class="muted">← 타임라인</RouterLink>
  <p v-if="error" class="error">{{ error }}</p>

  <template v-if="post">
    <PostCard ref="card" :post="post" />

    <section class="card">
      <form @submit.prevent="submit">
        <textarea v-model="text" rows="2" maxlength="1000" placeholder="댓글을 입력하세요" />
        <div class="row end">
          <span v-if="commentError" class="error">{{ commentError }}</span>
          <button class="btn primary" :disabled="sending || !text.trim()">{{ sending ? '등록 중…' : '댓글 등록' }}</button>
        </div>
      </form>
    </section>

    <section class="card">
      <h3>댓글</h3>
      <p v-if="!comments.length && !loadingComments" class="muted">아직 댓글이 없습니다.</p>
      <div v-for="c in comments" :key="c.id" class="comment">
        <strong>{{ users.name(c.userId) }}</strong> <small>{{ timeAgo(c.createdAt) }}</small>
        <p class="content">{{ c.content }}</p>
      </div>
      <div class="center">
        <button v-if="nextCursor" class="btn" :disabled="loadingComments" @click="loadComments">
          {{ loadingComments ? '불러오는 중…' : '댓글 더 보기' }}
        </button>
      </div>
    </section>
  </template>
</template>
