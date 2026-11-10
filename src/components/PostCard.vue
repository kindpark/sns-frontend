<script setup lang="ts">
import { ref, watch } from 'vue'
import { postApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { Post } from '@/api/types'
import { useUserStore } from '@/stores/users'
import { timeAgo } from '@/utils/format'

// link: 카드에서 이 글의 상세(스레드) 화면으로 이동할 수 있게 한다
// hideParent: 스레드 화면처럼 부모 글이 이미 위에 보일 때 "원글 보기" 줄을 숨긴다
const props = defineProps<{ post: Post; link?: boolean; hideParent?: boolean }>()
const users = useUserStore()
// 초기값 설정
const likeCount = ref(props.post.likeCount)
const commentCount = ref(props.post.commentCount)
const liked = ref(props.post.liked)
const busy = ref(false)
const error = ref('')

watch(()=> props.post, (newPost) =>{
  if(!newPost) return
  likeCount.value = newPost.likeCount
  commentCount.value = newPost.commentCount
  liked.value = newPost.liked
},{deep: true}// 객체 내부 프로퍼티 부분까지 안전하게 감지하기 위해 deep 옵션 사용
)

async function toggleLike() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await postApi.toggleLike(props.post.id)
    liked.value = data.liked
    //props.post가 직접 변경되지 않더라도 내부 상태가 안전하게 업데이트
    likeCount.value = Math.max(0, likeCount.value + (data.liked ? 1 : -1))
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

defineExpose({
  bumpReply: () => {
    commentCount.value += 1
  }
})
</script>

<template>
  <article class="card post">
    <header class="post-head">
      <strong :title="`사용자 #${post.userId}`">{{ users.name(post.userId) }}</strong>
      <RouterLink v-if="link" :to="{ name: 'post', params: { id: post.id } }">
        <small>{{ timeAgo(post.createdAt) }}</small>
      </RouterLink>
      <small v-else>{{ timeAgo(post.createdAt) }}</small>
    </header>

    <p v-if="post.parentId != null && !hideParent" class="reply-to">
      <RouterLink :to="{ name: 'post', params: { id: post.parentId } }">↩ 답글 · 원글 보기</RouterLink>
    </p>

    <p class="content">{{ post.content }}</p>
    <img v-if="post.imageUrl" :src="post.imageUrl" alt="" class="post-img" loading="lazy" referrerpolicy="no-referrer" />

    <footer class="post-foot">
      <button class="btn ghost" :class="{ active: liked }" :disabled="busy" @click="toggleLike">
        {{ liked ? '❤️' : '🤍' }} {{ likeCount }}
      </button>
      <RouterLink v-if="link" :to="{ name: 'post', params: { id: post.id } }" class="btn ghost" title="답글">
        💬 {{ commentCount }}
      </RouterLink>
      <span v-else class="muted" title="답글">💬 {{ commentCount }}</span>
    </footer>
    <p v-if="error" class="error">{{ error }}</p>
  </article>
</template>
