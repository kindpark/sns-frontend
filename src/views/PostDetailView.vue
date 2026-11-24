<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { postApi } from '@/api'
import { errorMessage } from '@/api/http'
import type { Post } from '@/api/types'
import PostCard from '@/components/PostCard.vue'
import { useUserStore } from '@/stores/users'
import CharCount from '@/components/CharCount.vue'
import { MAX_POST_LENGTH } from '@/utils/post'

/**
 * X 스타일 스레드 화면.
 *  위: 부모 글들 (parentId 를 따라 올라가며 조회, 대화의 시작이 맨 위)
 *  가운데: 지금 보는 글
 *  아래: 이 글에 직접 달린 답글 목록. 답글도 게시글이라 PostCard 로 보여주고, 누르면 그 답글의 스레드로 이동한다.
 */

// 부모를 한 장씩 따라 올라가므로 요청이 깊이만큼 나간다. 너무 깊으면 멈추고 "이전 대화 더 보기" 링크를 둔다.
const MAX_ANCESTORS = 10

const props = defineProps<{ id: number }>()
const users = useUserStore()
const router = useRouter()

const post = ref<Post | null>(null)
const error = ref('')
const card = ref<InstanceType<typeof PostCard> | null>(null)
const mainEl = ref<HTMLElement | null>(null)

const ancestors = ref<Post[]>([]) // 오래된 순
// 'more': 더 올라갈 부모가 있지만 MAX_ANCESTORS 에서 멈춤, 'missing': 부모를 불러오지 못함(삭제 등)
const parentState = ref<'none' | 'more' | 'missing'>('none')
const hiddenParentId = ref<number | null>(null)

const replies = ref<Post[]>([])
const nextCursor = ref<number | null>(null)
const loadingReplies = ref(false)
const repliesError = ref('')

const text = ref('')
const sending = ref(false)
const sendError = ref('')

// 다른 글로 이동할 때마다 1씩 늘린다. 이전 글에 대한 응답이 늦게 도착하면 이 값이 달라 무시된다.
let viewSeq = 0

async function loadAncestors(start: Post, seq: number) {
  const chain: Post[] = []
  let parentId = start.parentId ?? null
  let missing = false
  while (parentId != null && chain.length < MAX_ANCESTORS) {
    try {
      const { data } = await postApi.get(parentId)
      if (seq !== viewSeq) return
      chain.unshift(data)
      parentId = data.parentId ?? null
    } catch {
      missing = true
      break
    }
  }
  await users.ensure(chain.map((p) => p.userId))
  if (seq !== viewSeq) return

  ancestors.value = chain
  parentState.value = parentId == null ? 'none' : missing ? 'missing' : 'more'
  hiddenParentId.value = parentId
  // 부모 글이 위에 끼어들면 보던 글이 아래로 밀리므로, 보던 글을 다시 화면 위쪽에 맞춘다
  if (chain.length || parentState.value !== 'none') {
    await nextTick()
    mainEl.value?.scrollIntoView({ block: 'start' })
  }
}

async function loadReplies() {
  if (loadingReplies.value) return
  const seq = viewSeq
  loadingReplies.value = true
  repliesError.value = ''
  try {
    const { data } = await postApi.replies(props.id, nextCursor.value)
    if (seq !== viewSeq) return
    await users.ensure(data.posts.map((r) => r.userId))
    if (seq !== viewSeq) return
    replies.value = [...replies.value, ...data.posts]
    nextCursor.value = data.nextCursor
  } catch (e) {
    if (seq === viewSeq) repliesError.value = errorMessage(e)
  } finally {
    if (seq === viewSeq) loadingReplies.value = false
  }
}

async function load(id: number) {
  const seq = ++viewSeq
  post.value = null
  error.value = ''
  ancestors.value = []
  parentState.value = 'none'
  hiddenParentId.value = null
  replies.value = []
  nextCursor.value = null
  loadingReplies.value = false
  repliesError.value = ''
  text.value = ''
  sending.value = false
  sendError.value = ''

  if (!id) return
  let current: Post
  try {
    const { data } = await postApi.get(id)
    if (seq !== viewSeq) return
    await users.ensure([data.userId])
    if (seq !== viewSeq) return
    current = data
    post.value = data
  } catch (e) {
    if (seq === viewSeq) error.value = errorMessage(e)
    return
  }
  void loadAncestors(current, seq)
  await loadReplies()
}

watch(() => props.id, (id) => load(id), { immediate: true })

// 주소를 직접 열어 들어온 경우(이전 화면 없음)에는 타임라인으로
function goBack() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'feed' })
}

// 삭제 처리 (X 와 같이)
//  - 지금 보는 글을 지우면: 답글이었으면 부모 스레드로, 원글이었으면 타임라인으로 이동
//  - 위쪽 부모 글을 지우면: 스레드 연결이 바뀌므로 다시 불러온다
//  - 아래 답글을 지우면: 목록에서 빼고 💬 숫자를 1 줄인다
function onMainDeleted() {
  const parentId = post.value?.parentId
  if (parentId != null) router.replace({ name: 'post', params: { id: parentId } })
  else router.replace({ name: 'feed' })
}
function onAncestorDeleted() {
  void load(props.id)
}
function onReplyDeleted(id: number) {
  replies.value = replies.value.filter((r) => r.id !== id)
  card.value?.bumpReply(-1)
}

async function submit() {
  const content = text.value.trim()
  if (!content || sending.value) return
  const seq = viewSeq
  sending.value = true
  sendError.value = ''
  try {
    const { data } = await postApi.reply(props.id, content)
    if (seq !== viewSeq) return // 보내는 사이 다른 글로 이동했다. 답글은 저장됐지만 지금 화면과는 상관없다
    await users.ensure([data.userId])
    if (seq !== viewSeq) return
    // 답글은 오래된 순이다. 끝까지 불러온 상태면 맨 아래에 붙이고, 아니면 '더 보기'로 이어서 보게 둔다
    if (nextCursor.value === null) replies.value.push(data)
    card.value?.bumpReply()
    text.value = ''
  } catch (e) {
    if (seq === viewSeq) sendError.value = errorMessage(e)
  } finally {
    if (seq === viewSeq) sending.value = false
  }
}
</script>

<template>
  <div class="page-head">
    <button class="btn ghost icon" aria-label="뒤로" @click="goBack">←</button>
    <h2>게시물</h2>
  </div>
  <p v-if="error" class="error">{{ error }}</p>

  <template v-if="post">
    <section v-if="ancestors.length || parentState !== 'none'" class="thread">
      <RouterLink
        v-if="parentState === 'more' && hiddenParentId != null"
        :to="{ name: 'post', params: { id: hiddenParentId } }"
        class="muted"
      >
        ↑ 이전 대화 더 보기
      </RouterLink>
      <p v-else-if="parentState === 'missing'" class="card muted">삭제되었거나 볼 수 없는 게시물입니다.</p>
      <PostCard
        v-for="a in ancestors"
        :key="a.id"
        :post="a"
        link
        hide-parent
        class="thread-parent"
        @deleted="onAncestorDeleted"
      />
    </section>

    <div ref="mainEl" class="thread-main">
      <PostCard ref="card" :post="post" hide-parent large @deleted="onMainDeleted" />
    </div>

    <section class="card">
      <form @submit.prevent="submit">
        <textarea
          v-model="text"
          rows="2"
          :maxlength="MAX_POST_LENGTH"
          :placeholder="`${users.name(post.userId)}님에게 답글 남기기`"
        />
        <CharCount :text="text" :max="MAX_POST_LENGTH" />
        <div class="row end">
          <span v-if="sendError" class="error">{{ sendError }}</span>
          <button class="btn primary" :disabled="sending || !text.trim()">{{ sending ? '등록 중…' : '답글' }}</button>
        </div>
      </form>
    </section>

    <section class="replies">
      <h3>답글</h3>
      <p v-if="!replies.length && !loadingReplies && !repliesError" class="muted">아직 답글이 없습니다.</p>
      <PostCard v-for="r in replies" :key="r.id" :post="r" link hide-parent @deleted="onReplyDeleted" />
      <p v-if="repliesError" class="error">{{ repliesError }}</p>
      <div class="center">
        <button v-if="nextCursor" class="btn" :disabled="loadingReplies" @click="loadReplies">
          {{ loadingReplies ? '불러오는 중…' : '답글 더 보기' }}
        </button>
      </div>
    </section>
  </template>
</template>
