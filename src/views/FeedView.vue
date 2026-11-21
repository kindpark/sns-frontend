<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { feedApi, userApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { Post } from '@/api/types'
import PostCard from '@/components/PostCard.vue'
import PostComposer from '@/components/PostComposer.vue'
import XTimeline from '@/components/XTimeline.vue'
import { useUserStore } from '@/stores/users'

const users = useUserStore()
const route = useRoute()
// ?tab=x 면 X 탭. 우리 피드와 섞지 않는다 (API_SPEC §14.2)
const tab = computed(() => (route.query.tab === 'x' ? 'x' : 'home'))
const posts = ref<Post[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const loadError = ref('')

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

async function onCreated(created: Post) {
  await load(true)
  // 백엔드가 글 작성 때 내 피드 캐시를 비우지 않으면(evict) 다시 불러온 목록에 새 글이 없을 수 있다.
  // 그때는 방금 받은 글을 맨 위에 직접 붙인다 (X 처럼 쓰자마자 보이게)
  if (!posts.value.some((p) => p.id === created.id)) {
    await users.ensure([created.userId])
    posts.value = [created, ...posts.value]
  }
}

// 서버 피드 캐시가 아직 옛 목록을 줄 수 있으므로 다시 불러오지 않고 화면에서만 뺀다
function removePost(id: number) {
  posts.value = posts.value.filter((p) => p.id !== id)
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
  <nav class="tabs feed-tabs" role="tablist" aria-label="피드 탭">
    <RouterLink :to="{ query: {} }" replace role="tab" class="tab" :class="{ active: tab === 'home' }" :aria-selected="tab === 'home'">
      팔로잉
    </RouterLink>
    <RouterLink :to="{ query: { tab: 'x' } }" replace role="tab" class="tab" :class="{ active: tab === 'x' }" :aria-selected="tab === 'x'">
      X
    </RouterLink>
  </nav>

  <XTimeline v-if="tab === 'x'" />

  <template v-else>
  <PostComposer @created="onCreated" />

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
  <PostCard v-for="p in posts" :key="p.id" :post="p" link @deleted="removePost" @quoted="onCreated" />
  <p v-if="!loading && !posts.length && !loadError" class="muted center">
    아직 글이 없어요. 첫 글을 쓰거나 다른 사용자를 팔로우해 보세요.
  </p>

  <div class="center">
    <button v-if="nextCursor" class="btn" :disabled="loading" @click="load(false)">
      {{ loading ? '불러오는 중…' : '더 보기' }}
    </button>
  </div>
  </template>
</template>
