<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { chatApi, postApi, userApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import { postImages, type Post, type Profile, type ProfileTab, type ProfileUpdate } from '@/api/types'
import PostCard from '@/components/PostCard.vue'
import PostComposer from '@/components/PostComposer.vue'
import ProfileEditDialog from '@/components/ProfileEditDialog.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { useChatStore } from '@/stores/chats'
import { useImageViewer } from '@/stores/imageViewer'
import { useUserStore } from '@/stores/users'
import { joinedText } from '@/utils/format'

/**
 * X 스타일 프로필 (API_SPEC §8).
 *  헤더: 배너 · 사진 · 이름 · @아이디 · 소개 · 가입일 · 팔로잉/팔로워 수 · (본인) 프로필 수정 / (타인) 팔로우
 *  탭: 게시물(원글) · 답글 · 재게시 · 미디어
 * 백엔드에 프로필 API 가 아직 없으면(404) 있는 API 로 대신 보여주고, 무엇이 빠졌는지 안내한다.
 *  - 헤더: GET /users?ids= 의 기본 정보 (카운트·가입일 없음)
 *  - 탭: 본인이면 GET /posts/me, 남이면 GET /posts/all 에서 그 사람 글만 골라 보여줌
 */
const props = defineProps<{ id: number }>()

const TABS: { key: ProfileTab; label: string; empty: string }[] = [
  { key: 'posts', label: '게시물', empty: '아직 게시물이 없습니다.' },
  { key: 'replies', label: '답글', empty: '아직 답글이 없습니다.' },
  { key: 'reposts', label: '재게시', empty: '아직 재게시한 글이 없습니다.' },
  { key: 'media', label: '미디어', empty: '사진이 있는 게시물이 없습니다.' }
]

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const users = useUserStore()
const viewer = useImageViewer()

const isMe = computed(() => auth.user?.id === props.id)
const tab = computed<ProfileTab>(() => {
  const t = route.query.tab
  return TABS.some((x) => x.key === t) ? (t as ProfileTab) : 'posts'
})
const tabInfo = computed(() => TABS.find((t) => t.key === tab.value)!)

// ---- 헤더 ----
const profile = ref<Profile | null>(null)
const profileError = ref('')
const profileFallback = ref(false)
const following = ref<boolean | null>(null)
const followBusy = ref(false)
const followMsg = ref('')
const followErr = ref('')
const editOpen = ref(false)

// ---- 쪽지 (§15) ----
const chats = useChatStore()
const dmBusy = ref(false)

/** 이 사람과의 방을 열고(없으면 서버가 만든다) 대화 화면으로 간다. 보낼 수 있는지는 보낼 때 서버가 판단한다 */
async function openDm() {
  if (dmBusy.value) return
  dmBusy.value = true
  followErr.value = ''
  try {
    const { data } = await chatApi.openRoom(props.id)
    router.push({ name: 'chat-room', params: { roomId: data.id }, query: { with: data.otherUserId } })
  } catch (e) {
    followErr.value = errorMessage(e)
  } finally {
    dmBusy.value = false
  }
}

let profileSeq = 0

async function loadProfile(id: number) {
  const seq = ++profileSeq
  profile.value = null
  profileError.value = ''
  profileFallback.value = false
  following.value = null
  followMsg.value = ''
  followErr.value = ''
  editOpen.value = false
  try {
    const { data } = await userApi.profile(id)
    if (seq !== profileSeq) return
    profile.value = { ...data, postCount: null }
    void loadPostCount(id, seq) // 글 수는 post 쪽 API. 헤더를 막지 않게 따로, 기다리지 않고
    following.value = data.followedByMe
    users.put({ id, nickname: data.nickname, handle: data.handle, bio: data.bio, profileImageUrl: data.profileImageUrl })
  } catch (e) {
    if (seq !== profileSeq) return
    if (!isMissingApi(e)) {
      profileError.value = errorMessage(e)
      return
    }
    await users.ensure([id])
    if (seq !== profileSeq) return
    const u = users.get(id)
    if (!u) {
      profileError.value = '존재하지 않는 사용자입니다.'
      return
    }
    profileFallback.value = true
    profile.value = {
      id,
      handle: u.handle ?? null,
      nickname: u.nickname,
      bio: u.bio,
      profileImageUrl: u.profileImageUrl,
      bannerImageUrl: null,
      createdAt: null,
      followerCount: null,
      followingCount: null,
      postCount: null,
      me: auth.user?.id === id,
      followedByMe: null
    }
  }
}

/** 원글 수. 실패하면 숫자만 안 보이고 나머지 헤더는 그대로 */
async function loadPostCount(id: number, seq: number) {
  try {
    const { data } = await userApi.postCount(id)
    const n = typeof data === 'number' ? data : data?.count
    if (seq !== profileSeq || !profile.value || typeof n !== 'number') return
    profile.value.postCount = n
  } catch {
    /* 글 수 API 가 없거나 실패: 표시만 생략 */
  }
}

async function toggleFollow() {
  if (followBusy.value) return
  followBusy.value = true
  followMsg.value = ''
  followErr.value = ''
  const knewState = following.value !== null
  try {
    const { data } = await userApi.toggleFollow(props.id)
    following.value = data.following
    // 토글이라 상태는 반드시 바뀐다 → 팔로워 수를 ±1
    if (profile.value?.followerCount != null) {
      profile.value.followerCount = Math.max(0, profile.value.followerCount + (data.following ? 1 : -1))
    }
    if (!knewState && !data.following) followMsg.value = '이미 팔로우 중이어서 팔로우를 해제했습니다.'
    else if (data.following) followMsg.value = '타임라인에는 최대 1분 뒤 반영됩니다.'
  } catch (e) {
    followErr.value = errorMessage(e)
  } finally {
    followBusy.value = false
  }
}

function onSaved(changes: ProfileUpdate, server: Profile | null) {
  if (!profile.value) return
  profile.value = server ? { ...profile.value, ...server } : { ...profile.value, ...changes }
  const p = profile.value
  users.put({ id: p.id, nickname: p.nickname, handle: p.handle, bio: p.bio, profileImageUrl: p.profileImageUrl })
  auth.patchUser({ nickname: p.nickname })
}

// ---- 탭 목록 ----
const posts = ref<Post[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const listError = ref('')
// 탭 API 가 없을 때 대신한 경로. 'mine': GET /posts/me, 'all': GET /posts/all 에서 이 사람 글만
const listFallback = ref<'none' | 'mine' | 'all'>('none')
let sourceCache: Post[] | null = null // 이 사람의 글 전체 (대체 경로로 받은 것)
let listSeq = 0

function pickMine(all: Post[], t: ProfileTab): Post[] {
  const list =
    t === 'posts'
      ? all.filter((p) => p.parentId == null)
      : t === 'replies'
        ? all.filter((p) => p.parentId != null)
        : t === 'media'
          ? all.filter((p) => postImages(p).length > 0)
          : [] // 재게시는 아직 기능이 없다
  return [...list].sort((a, b) => b.id - a.id)
}

async function loadPosts(reset: boolean) {
  if (!reset && loading.value) return
  const seq = reset ? ++listSeq : listSeq
  const id = props.id
  const t = tab.value
  if (reset) {
    posts.value = []
    nextCursor.value = null
    listFallback.value = 'none'
  }
  loading.value = true
  listError.value = ''
  try {
    const { data } = await userApi.posts(id, t, reset ? null : nextCursor.value)
    if (seq !== listSeq) return
    await users.ensure(data.posts.map((p) => p.userId))
    if (seq !== listSeq) return
    posts.value = reset ? data.posts : [...posts.value, ...data.posts]
    nextCursor.value = data.nextCursor
  } catch (e) {
    if (seq !== listSeq) return
    if (!isMissingApi(e)) {
      listError.value = errorMessage(e)
      return
    }
    try {
      // 본인: GET /posts/me, 남: GET /posts/all 에서 그 사람 글만 고른다
      if (!sourceCache) {
        const source = isMe.value ? (await postApi.mine()).data : (await postApi.all()).data
        sourceCache = source.filter((p) => p.userId === id)
      }
      if (seq !== listSeq) return
      const picked = pickMine(sourceCache, t)
      await users.ensure(picked.map((p) => p.userId))
      if (seq !== listSeq) return
      posts.value = picked
      nextCursor.value = null
      listFallback.value = isMe.value ? 'mine' : 'all'
    } catch (e2) {
      if (seq === listSeq) listError.value = errorMessage(e2)
    }
  } finally {
    if (seq === listSeq) loading.value = false
  }
}

function onDeleted(id: number) {
  const removed = posts.value.find((p) => p.id === id)
  posts.value = posts.value.filter((p) => p.id !== id)
  if (sourceCache) sourceCache = sourceCache.filter((p) => p.id !== id)
  if (removed && removed.parentId == null && profile.value?.postCount != null) {
    profile.value.postCount = Math.max(0, profile.value.postCount - 1)
  }
}

/** 내 프로필에서 새 글을 쓰면: 글 수 +1, 지금 탭에 맞는 글이면 목록 맨 앞에 붙인다 */
async function onCreated(created: Post) {
  if (sourceCache) sourceCache = [created, ...sourceCache]
  if (created.parentId == null && profile.value?.postCount != null) {
    profile.value.postCount += 1
  }
  if (!pickMine([created], tab.value).length) return // 예: 답글·재게시 탭이면 그 목록에는 안 넣는다
  if (posts.value.some((p) => p.id === created.id)) return
  await users.ensure([created.userId])
  posts.value = [created, ...posts.value]
}

watch(
  () => props.id,
  (id) => {
    sourceCache = null
    void loadProfile(id)
    void loadPosts(true)
  },
  { immediate: true }
)
watch(tab, () => void loadPosts(true))

function goBack() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'feed' })
}
</script>

<template>
  <div class="page-head">
    <button class="btn ghost icon" aria-label="뒤로" @click="goBack">←</button>
    <div>
      <h2>{{ profile?.nickname ?? users.name(id) }}</h2>
      <small v-if="profile?.postCount != null">게시물 {{ profile.postCount }}개</small>
    </div>
  </div>

  <p v-if="profileError" class="error">{{ profileError }}</p>

  <section v-if="profile" class="card profile">
    <div class="banner">
      <button
        v-if="profile.bannerImageUrl"
        type="button"
        class="img-zoom banner-zoom"
        aria-label="배경 사진 크게 보기"
        @click="viewer.open(profile.bannerImageUrl, { alt: '배경 사진' })"
      >
        <img :src="profile.bannerImageUrl" alt="" referrerpolicy="no-referrer" />
      </button>
    </div>
    <div class="profile-top">
      <button
        v-if="profile.profileImageUrl"
        type="button"
        class="img-zoom avatar-zoom"
        aria-label="프로필 사진 크게 보기"
        @click="viewer.open(profile.profileImageUrl, { alt: '프로필 사진', shape: 'round' })"
      >
        <UserAvatar class="profile-avatar" :user-id="profile.id" :size="88" :src="profile.profileImageUrl" :name="profile.nickname" />
      </button>
      <UserAvatar
        v-else
        class="profile-avatar"
        :user-id="profile.id"
        :size="88"
        :src="profile.profileImageUrl"
        :name="profile.nickname"
      />
      <button v-if="isMe" class="btn" @click="editOpen = true">프로필 수정</button>
      <span v-else class="row profile-actions">
        <button
          v-if="chats.available"
          class="btn"
          :disabled="dmBusy"
          :aria-label="`${profile.nickname}님에게 쪽지 보내기`"
          title="쪽지 보내기"
          @click="openDm"
        >
          📩
        </button>
        <button
          class="btn follow-btn"
          :class="following ? 'following' : 'primary'"
          :disabled="followBusy"
          @click="toggleFollow"
        >
          <span class="label-default">{{ following ? '팔로잉' : '팔로우' }}</span>
          <span v-if="following" class="label-hover">언팔로우</span>
        </button>
      </span>
    </div>

    <h1 class="profile-name">{{ profile.nickname }}</h1>
    <p class="muted profile-handle">{{ profile.handle ? `@${profile.handle}` : `#${profile.id}` }}</p>
    <p v-if="profile.bio" class="profile-bio">{{ profile.bio }}</p>
    <p v-if="profile.createdAt" class="muted">📅 {{ joinedText(profile.createdAt) }}</p>
    <!-- 팔로워 목록은 공개, 팔로잉 목록은 본인만 볼 수 있다 (API_SPEC §8.1). 숫자를 모르면 이름만 보여준다 -->
    <p class="profile-counts">
      <RouterLink v-if="isMe" :to="{ name: 'followings', params: { id } }">
        <strong v-if="profile.followingCount != null">{{ profile.followingCount }}</strong> 팔로잉
      </RouterLink>
      <span v-else-if="profile.followingCount != null"><strong>{{ profile.followingCount }}</strong> 팔로잉</span>
      <RouterLink :to="{ name: 'followers', params: { id } }">
        <strong v-if="profile.followerCount != null">{{ profile.followerCount }}</strong> 팔로워
      </RouterLink>
    </p>
    <p v-if="followMsg" class="ok">{{ followMsg }}</p>
    <p v-if="followErr" class="error">{{ followErr }}</p>
    <p v-if="profileFallback" class="notice">
      백엔드에 프로필 API(<code>GET /users/{id}/profile</code>)가 아직 없어 기본 정보만 보여줍니다.
    </p>
  </section>

  <!-- 글쓰기 창은 내 프로필에서만. 다른 사람 프로필로 옮기면 isMe 가 false 가 되어 사라진다 -->
  <PostComposer v-if="isMe" @created="onCreated" />

  <nav class="tabs" role="tablist" aria-label="프로필 탭">
    <RouterLink
      v-for="t in TABS"
      :key="t.key"
      :to="{ query: t.key === 'posts' ? {} : { tab: t.key } }"
      replace
      role="tab"
      class="tab"
      :class="{ active: tab === t.key }"
      :aria-selected="tab === t.key"
    >
      {{ t.label }}
    </RouterLink>
  </nav>

  <p v-if="listFallback === 'mine'" class="notice">
    탭 API(<code>GET /users/{id}/posts</code>)가 아직 없어 내 글 전체(<code>GET /posts/me</code>)에서 골라 보여줍니다.
  </p>
  <p v-else-if="listFallback === 'all'" class="notice">
    탭 API(<code>GET /users/{id}/posts</code>)가 아직 없어 전체 글(<code>GET /posts/all</code>)에서 이 사람 글만 골라 보여줍니다.
  </p>
  <p v-if="listError" class="error">{{ listError }}</p>

  <PostCard v-for="p in posts" :key="p.id" :post="p" link @deleted="onDeleted" />
  <p v-if="!loading && !posts.length && !listError" class="muted center">
    {{ tabInfo.empty }}
  </p>

  <div class="center">
    <button v-if="nextCursor" class="btn" :disabled="loading" @click="loadPosts(false)">
      {{ loading ? '불러오는 중…' : '더 보기' }}
    </button>
  </div>

  <ProfileEditDialog v-if="editOpen && profile" :profile="profile" @close="editOpen = false" @saved="onSaved" />
</template>
