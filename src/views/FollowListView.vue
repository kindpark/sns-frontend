<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { userApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { FollowPage, FollowUser } from '@/api/types'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { useUserStore } from '@/stores/users'

/**
 * X 스타일 팔로워 / 팔로잉 목록 (API_SPEC §8.3).
 *  - 팔로워: 누구나 볼 수 있다  GET /users/{id}/followers
 *  - 팔로잉: 본인만 볼 수 있다  GET /users/me/followings
 * 줄마다 사진 · 이름 · @아이디 · 소개 · 팔로우 버튼(내 자신이면 없음)을 보여준다.
 */
const props = defineProps<{ id: number; kind: 'followers' | 'followings' }>()

const router = useRouter()
const auth = useAuthStore()
const users = useUserStore()

const isMe = computed(() => auth.user?.id === props.id)
// 팔로잉 목록은 본인만 볼 수 있다. 남의 팔로잉 주소로 들어오면 목록 대신 안내를 보여준다
const blocked = computed(() => props.kind === 'followings' && !isMe.value)

const rows = ref<FollowUser[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const error = ref('')
const missing = ref(false)
let seq = 0

// 백엔드 페이지 DTO 의 목록 필드 이름이 users 로 정해지기 전(list)에도 읽을 수 있게 한다
function rowsOf(page: FollowPage & { list?: FollowUser[] }) {
  return page.users ?? page.list ?? []
}

async function load(reset: boolean) {
  if (!reset && loading.value) return
  const my = reset ? ++seq : seq
  if (reset) {
    rows.value = []
    nextCursor.value = null
    missing.value = false
  }
  error.value = ''
  if (blocked.value) return
  loading.value = true
  try {
    const cursor = reset ? null : nextCursor.value
    const { data } =
      props.kind === 'followers'
        ? await userApi.followers(props.id, cursor)
        : await userApi.myFollowings(cursor)
    if (my !== seq) return
    const page = rowsOf(data)
    // 다른 화면에서도 이름·사진을 바로 쓸 수 있게 캐시에 넣는다 (버튼 상태는 보는 사람마다 달라 넣지 않는다)
    page.forEach(({ id, nickname, handle, bio, profileImageUrl }) =>
      users.put({ id, nickname, handle, bio, profileImageUrl })
    )
    rows.value = reset ? page : [...rows.value, ...page]
    nextCursor.value = data.nextCursor
  } catch (e) {
    if (my !== seq) return
    if (isMissingApi(e)) missing.value = true
    else error.value = errorMessage(e)
  } finally {
    if (my === seq) loading.value = false
  }
}

watch(
  () => [props.id, props.kind],
  () => {
    void users.ensure([props.id])
    void load(true)
  },
  { immediate: true }
)

// ---- 팔로우 버튼 ----
const busy = ref<Set<number>>(new Set())
const rowError = ref<Record<number, string>>({})

async function toggle(row: FollowUser) {
  if (busy.value.has(row.id)) return
  busy.value.add(row.id)
  delete rowError.value[row.id]
  try {
    const { data } = await userApi.toggleFollow(row.id)
    row.followedByMe = data.following
  } catch (e) {
    rowError.value[row.id] = errorMessage(e)
  } finally {
    busy.value.delete(row.id)
  }
}

function goBack() {
  if (window.history.state?.back) router.back()
  else router.push({ name: 'profile', params: { id: props.id } })
}

const apiPath = computed(() => (props.kind === 'followers' ? `GET /users/${props.id}/followers` : 'GET /users/me/followings'))
const emptyText = computed(() =>
  props.kind === 'followers'
    ? isMe.value
      ? '아직 나를 팔로우하는 사람이 없습니다.'
      : '아직 이 사람을 팔로우하는 사람이 없습니다.'
    : '아직 팔로우한 사람이 없습니다.'
)
</script>

<template>
  <div class="page-head">
    <button class="btn ghost icon" aria-label="뒤로" @click="goBack">←</button>
    <div>
      <h2>{{ users.name(id) }}</h2>
      <small class="muted">{{ users.handle(id) }}</small>
    </div>
  </div>

  <nav class="tabs" role="tablist" aria-label="팔로우 목록">
    <RouterLink
      :to="{ name: 'followers', params: { id } }"
      replace
      role="tab"
      class="tab"
      :class="{ active: kind === 'followers' }"
      :aria-selected="kind === 'followers'"
    >
      팔로워
    </RouterLink>
    <RouterLink
      v-if="isMe"
      :to="{ name: 'followings', params: { id } }"
      replace
      role="tab"
      class="tab"
      :class="{ active: kind === 'followings' }"
      :aria-selected="kind === 'followings'"
    >
      팔로잉
    </RouterLink>
  </nav>

  <p v-if="blocked" class="notice">팔로잉 목록은 본인만 볼 수 있습니다.</p>
  <p v-else-if="missing" class="notice">
    백엔드에 목록 API(<code>{{ apiPath }}</code>)가 아직 없습니다.
  </p>
  <p v-if="error" class="error">{{ error }}</p>

  <ul v-if="rows.length" class="card follow-list">
    <li v-for="row in rows" :key="row.id" class="follow-row">
      <RouterLink :to="{ name: 'profile', params: { id: row.id } }" class="follow-who">
        <UserAvatar :user-id="row.id" :size="44" :src="row.profileImageUrl" :name="row.nickname" />
        <span class="follow-text">
          <strong>{{ row.nickname }}</strong>
          <small class="muted">{{ row.handle ? `@${row.handle}` : `#${row.id}` }}</small>
          <span v-if="row.bio" class="follow-bio">{{ row.bio }}</span>
        </span>
      </RouterLink>
      <div v-if="row.id !== auth.user?.id" class="follow-action">
        <button
          class="btn follow-btn"
          :class="row.followedByMe ? 'following' : 'primary'"
          :disabled="busy.has(row.id)"
          :aria-label="`${row.nickname} ${row.followedByMe ? '팔로우 해제' : '팔로우'}`"
          @click="toggle(row)"
        >
          <span class="label-default">{{ row.followedByMe ? '팔로잉' : '팔로우' }}</span>
          <span v-if="row.followedByMe" class="label-hover">언팔로우</span>
        </button>
        <small v-if="rowError[row.id]" class="error">{{ rowError[row.id] }}</small>
      </div>
    </li>
  </ul>
  <p v-else-if="!loading && !error && !missing && !blocked" class="muted center">{{ emptyText }}</p>

  <div class="center">
    <button v-if="nextCursor" class="btn" :disabled="loading" @click="load(false)">
      {{ loading ? '불러오는 중…' : '더 보기' }}
    </button>
  </div>
</template>
