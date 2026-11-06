<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { feedApi, postApi, userApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { Post } from '@/api/types'
import PostCard from '@/components/PostCard.vue'
import { useUserStore } from '@/stores/users'

const users = useUserStore()
const posts = ref<Post[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const loadError = ref('')

const content = ref('')
const imageUrl = ref('')
const posting = ref(false)
const postError = ref('')

const followId = ref<number | null>(null)
const followMsg = ref('')
const followErr = ref('')
let currentRequestId = 0;
async function load(reset: boolean) {
  // 더 보기 요청일때만 로딩 검사
  if (!reset && loading.value) return
  loading.value = true
  loadError.value = ''
  //새 요청이 발생할때 고유번호 발급
  const requestId = ++currentRequestId
  try {
    const { data } = await feedApi.list(reset ? null : nextCursor.value)
    await users.ensure(data.posts.map((p) => p.userId)) // 닉네임을 먼저 받아 두면 깜빡임이 없다
    //비동기 작업이 모두 끝난 뒤, 이 요청이 최신 요청인지 검증하고 그렇지 않으면 버림
    if(requestId !== currentRequestId){
      return
    }
    posts.value = reset ? data.posts : [...posts.value, ...data.posts]
    nextCursor.value = data.nextCursor
  } catch (e) {
    if(requestId === currentRequestId){
      loadError.value = errorMessage(e)
    }
  } finally {
    if (requestId === currentRequestId){
      loading.value = false
    }
  }
}

async function submitPost() {
  if (!content.value.trim()) return
  posting.value = true
  postError.value = ''
  try {
    await postApi.create(content.value.trim(), imageUrl.value.trim())
    content.value = ''
    imageUrl.value = ''
    await load(true) // 내 피드 캐시는 서버에서 즉시 무효화됨
  } catch (e) {
    postError.value = errorMessage(e)
  } finally {
    posting.value = false
  }
}

async function toggleFollow() {
  followMsg.value = ''
  followErr.value = ''
  const id = followId.value
  if (!id || id < 1) return
  try {
    const { data } = await userApi.toggleFollow(id)
    await users.ensure([id])
    followMsg.value = data.following
      ? `${users.name(id)} 님을 팔로우했습니다. 피드에는 최대 1분 뒤 반영됩니다.`
      : `${users.name(id)} 님 팔로우를 해제했습니다.`
  } catch (e) {
    followErr.value = errorMessage(e)
  }
}

onMounted(() => load(true))
</script>

<template>
  <section class="card">
    <form @submit.prevent="submitPost">
      <textarea v-model="content" rows="3" maxlength="5000" placeholder="무슨 일이 일어나고 있나요?" />
      <input v-model.trim="imageUrl" type="url" maxlength="500" placeholder="이미지 URL (선택)" />
      <div class="row end">
        <span v-if="postError" class="error">{{ postError }}</span>
        <button class="btn primary" :disabled="posting || !content.trim()">{{ posting ? '게시 중…' : '게시' }}</button>
      </div>
    </form>
  </section>

  <section class="card">
    <form class="row" @submit.prevent="toggleFollow">
      <input v-model.number="followId" type="number" min="1" placeholder="사용자 ID로 팔로우/해제 (예: 2)" />
      <button class="btn">팔로우 토글</button>
    </form>
    <p v-if="followMsg" class="ok">{{ followMsg }}</p>
    <p v-if="followErr" class="error">{{ followErr }}</p>
  </section>

  <div class="row between">
    <h2>타임라인</h2>
    <button class="btn ghost" :disabled="loading" @click="load(true)">새로고침</button>
  </div>

  <p v-if="loadError" class="error">{{ loadError }}</p>
  <PostCard v-for="p in posts" :key="p.id" :post="p" link />
  <p v-if="!loading && !posts.length && !loadError" class="muted center">
    아직 글이 없어요. 첫 글을 쓰거나 다른 사용자를 팔로우해 보세요.
  </p>

  <div class="center">
    <button v-if="nextCursor" class="btn" :disabled="loading" @click="load(false)">
      {{ loading ? '불러오는 중…' : '더 보기' }}
    </button>
  </div>
</template>
