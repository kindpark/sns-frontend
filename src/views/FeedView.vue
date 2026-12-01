<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { feedApi, userApi } from '@/api'
import axios from 'axios'
import { errorMessage, isMissingApi } from '@/api/http'
import { useAuthStore } from '@/stores/auth'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import type { Post } from '@/api/types'
import PostCard from '@/components/PostCard.vue'
import PostComposer from '@/components/PostComposer.vue'
import XTimeline from '@/components/XTimeline.vue'
import { useUserStore } from '@/stores/users'

const users = useUserStore()
const auth = useAuthStore()
const route = useRoute()
// ?tab=x 면 X 탭. 우리 피드와 섞지 않는다 (API_SPEC §14.2)
const tab = computed(() => (route.query.tab === 'x' ? 'x' : 'home'))
const posts = ref<Post[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const loadError = ref('')

const followHandle = ref('')
const followBusy = ref(false)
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
    // 닉네임을 먼저 받아 두면 깜빡임이 없다. 재게시 카드는 "○○님이 재게시함" 이름도 필요하다
    await users.ensure(data.posts.flatMap((p) => (p.repostedBy ? [p.userId, p.repostedBy] : [p.userId])))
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

/**
 * @아이디로 팔로우/해제. 아이디 → 사용자 id 를 먼저 찾고(GET /users/handle/{handle}), 그 id 로 토글한다.
 * 찾기는 첫 글자를 검사하지 않는다 (규칙이 생기기 전에 만든 아이디도 찾을 수 있게). 앞의 @ 는 붙여도 된다.
 */
const HANDLE_RE = /^[a-z0-9_]{4,15}$/
async function toggleFollow() {
  followMsg.value = ''
  followErr.value = ''
  const handle = followHandle.value.trim().replace(/^@/, '').toLowerCase()
  if (!handle) return
  if (!HANDLE_RE.test(handle)) {
    followErr.value = '아이디는 영문 소문자·숫자·_ 4~15자입니다.'
    return
  }
  followBusy.value = true
  try {
    let target
    try {
      target = (await userApi.byHandle(handle)).data
    } catch (e) {
      if (isMissingApi(e)) followErr.value = '백엔드에 아이디로 찾기 API(GET /users/handle/{handle})가 아직 없습니다.'
      else if (axios.isAxiosError(e) && e.response?.status === 404) followErr.value = `@${handle} 사용자를 찾을 수 없습니다.`
      else followErr.value = errorMessage(e)
      return
    }
    if (target.id === auth.user?.id) {
      followErr.value = '자기 자신은 팔로우할 수 없습니다.'
      return
    }
    const { data } = await userApi.toggleFollow(target.id)
    users.put(target)
    followMsg.value = data.following
      ? `${target.nickname}(@${handle}) 님을 팔로우했습니다. 피드에는 최대 1분 뒤 반영됩니다.`
      : `${target.nickname}(@${handle}) 님 팔로우를 해제했습니다.`
    followHandle.value = ''
  } catch (e) {
    followErr.value = errorMessage(e)
  } finally {
    followBusy.value = false
  }
}

onMounted(() => load(true))

// 휴대폰: 맨 위에서 아래로 당겼다 놓으면 지금 탭을 새로고침. X 탭은 컴포넌트를 다시 만들어 처음부터 불러온다
const xKey = ref(0)
const ptr = usePullToRefresh(async () => {
  if (tab.value === 'x') xKey.value++
  else await load(true)
})
</script>

<template>
  <div
    class="ptr"
    :class="{ ready: ptr.pull.value >= ptr.threshold, busy: ptr.refreshing.value }"
    :style="{ height: `${ptr.refreshing.value ? 44 : ptr.pull.value}px` }"
    role="status"
    aria-live="polite"
  >
    <span v-if="ptr.refreshing.value">새로고침 중…</span>
    <span v-else-if="ptr.pull.value > 0">{{ ptr.pull.value >= ptr.threshold ? '↑ 놓으면 새로고침' : '↓ 당겨서 새로고침' }}</span>
  </div>
  <nav class="tabs feed-tabs" role="tablist" aria-label="피드 탭">
    <RouterLink :to="{ query: {} }" replace role="tab" class="tab" :class="{ active: tab === 'home' }" :aria-selected="tab === 'home'">
      팔로잉
    </RouterLink>
    <RouterLink :to="{ query: { tab: 'x' } }" replace role="tab" class="tab" :class="{ active: tab === 'x' }" :aria-selected="tab === 'x'">
      X
    </RouterLink>
  </nav>

  <XTimeline v-if="tab === 'x'" :key="xKey" />

  <template v-else>
  <PostComposer @created="onCreated" />

  <section class="card">
    <form class="row" @submit.prevent="toggleFollow">
      <input
        v-model="followHandle"
        type="text"
        inputmode="text"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        maxlength="16"
        placeholder="@아이디로 팔로우/해제"
        aria-label="팔로우할 사용자의 @아이디"
      />
      <button class="btn" :disabled="followBusy || !followHandle.trim()">팔로우 토글</button>
    </form>
    <p v-if="followMsg" class="ok">{{ followMsg }}</p>
    <p v-if="followErr" class="error">{{ followErr }}</p>
  </section>

  <div class="row between">
    <h2>타임라인</h2>
    <button class="btn ghost" :disabled="loading" @click="load(true)">새로고침</button>
  </div>

  <p v-if="loadError" class="error">{{ loadError }}</p>
  <!-- 같은 글이 원글 항목과 재게시 항목으로 두 번 올 수 있어서 key 에 재게시한 사람을 붙인다 -->
  <PostCard v-for="p in posts" :key="`${p.id}:${p.repostedBy ?? ''}`" :post="p" link @deleted="removePost" @quoted="onCreated" />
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
