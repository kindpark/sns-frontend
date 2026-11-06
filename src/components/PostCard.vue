<script setup lang="ts">
import { ref, watch } from 'vue'
import { postApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { Post } from '@/api/types'
import { useUserStore } from '@/stores/users'
import { timeAgo } from '@/utils/format'

const props = defineProps<{ post: Post; link?: boolean }>()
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
  bumpComment: () => {
    commentCount.value += 1
  }
})
</script>

<template>
  <article class="card post">
    <header class="post-head">
      <strong :title="`사용자 #${post.userId}`">{{ users.name(post.userId) }}</strong>
      <small>{{ timeAgo(post.createdAt) }}</small>
    </header>

    <p class="content">{{ post.content }}</p>
    <img v-if="post.imageUrl" :src="post.imageUrl" alt="" class="post-img" loading="lazy" referrerpolicy="no-referrer" />

    <footer class="post-foot">
      <button class="btn ghost" :class="{ active: liked }" :disabled="busy" @click="toggleLike">
        {{ liked ? '❤️' : '🤍' }} {{ likeCount }}
      </button>
      <RouterLink v-if="link" :to="{ name: 'post', params: { id: post.id } }" class="btn ghost">
        💬 {{ commentCount }}
      </RouterLink>
      <span v-else class="muted">💬 {{ commentCount }}</span>
    </footer>
    <p v-if="error" class="error">{{ error }}</p>
  </article>
</template>
