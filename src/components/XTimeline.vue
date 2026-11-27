<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import { xApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { ApiErrorBody, XPost } from '@/api/types'
import { fullDate, timeAgo } from '@/utils/format'

/**
 * X 홈 타임라인 탭 (API_SPEC §14).
 *  - 연동 스위치: 켜짐 = 연동됨. connect 응답에 authorizeUrl 이 있으면(official) 그 주소로 이동, 없으면(fake) 바로 켜짐
 *  - 비용 보호(§14.5): 실패해도 자동으로 다시 부르지 않는다. "다시 시도" 를 눌러야만. 자동 새로고침도 없다
 */
type Status = 'loading' | 'missing' | 'off' | 'on'

const status = ref<Status>('loading')
const username = ref<string | null>(null)
const switching = ref(false)
const switchErr = ref('')

const items = ref<XPost[]>([])
const nextCursor = ref<string | null>(null)
const loading = ref(false)
const error = ref<{ code: string; message: string } | null>(null)
let requestId = 0

function codeOf(e: unknown): string {
  return axios.isAxiosError<ApiErrorBody>(e) ? (e.response?.data?.code ?? '') : ''
}

/** 에러 코드별 안내. 메시지는 사용자가 다음에 무엇을 하면 되는지 위주로 */
function describe(e: unknown) {
  const code = codeOf(e)
  switch (code) {
    case 'X_NOT_CONNECTED':
      return { code, message: 'X 계정이 연동되어 있지 않습니다.' }
    // 토큰은 서버가 자동으로 갱신한다. 이 코드가 오면 갱신까지 실패한 것(X 에서 앱 권한을 끊음 등)이라 다시 연결해야 한다
    case 'X_TOKEN_EXPIRED':
      return { code, message: 'X 연결이 끊어졌습니다. 스위치를 껐다 켜서 다시 연결해 주세요.' }
    // 우리 하루 한도와 X 의 15분 한도 둘 다 이 코드로 온다
    case 'X_RATE_LIMITED':
      return { code, message: 'X 피드 호출 한도에 도달했습니다. 나중에 다시 시도해 주세요.' }
    case 'X_UNAVAILABLE':
      return { code, message: 'X 피드를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }
    default:
      return { code, message: errorMessage(e) }
  }
}

async function loadStatus() {
  status.value = 'loading'
  try {
    const { data } = await xApi.status()
    username.value = data.username
    status.value = data.connected ? 'on' : 'off'
    if (data.connected) await load(true)
  } catch (e) {
    if (isMissingApi(e)) status.value = 'missing'
    else {
      status.value = 'off'
      switchErr.value = errorMessage(e)
    }
  }
}

async function load(reset: boolean) {
  if (loading.value && !reset) return
  const id = ++requestId
  loading.value = true
  error.value = null
  try {
    const { data } = await xApi.timeline(reset ? null : nextCursor.value)
    if (id !== requestId) return
    items.value = reset ? data.items : [...items.value, ...data.items]
    nextCursor.value = data.nextCursor
  } catch (e) {
    if (id !== requestId) return
    const d = describe(e)
    // 서버에서 연동이 사라졌으면(다른 탭에서 끔 등) 스위치도 맞춘다
    if (d.code === 'X_NOT_CONNECTED') {
      status.value = 'off'
      items.value = []
      nextCursor.value = null
      return
    }
    error.value = d
  } finally {
    if (id === requestId) loading.value = false
  }
}

async function onToggle() {
  if (switching.value) return
  switching.value = true
  switchErr.value = ''
  try {
    if (status.value === 'on') {
      await xApi.disconnect()
      requestId++ // 진행 중인 타임라인 응답은 버린다
      status.value = 'off'
      username.value = null
      items.value = []
      nextCursor.value = null
      error.value = null
      loading.value = false
    } else {
      const { data } = await xApi.connect()
      if (data.authorizeUrl) {
        window.location.href = data.authorizeUrl // official: X 로그인 → callback → 이 화면으로 돌아온다
        return
      }
      username.value = data.username
      status.value = 'on'
      await load(true)
    }
  } catch (e) {
    switchErr.value = errorMessage(e)
  } finally {
    switching.value = false
  }
}

function initialOf(p: XPost) {
  return (p.author.name || p.author.username || '?').trim().charAt(0).toUpperCase()
}

/**
 * X 에서 돌아온 콜백이 실패하면 서버가 /?tab=x&xError=1 로 보낸다 (취소, 시간 초과, 다른 브라우저 등).
 * 안내를 띄우고 주소에서 xError 는 지운다 -> 새로고침해도 같은 안내가 다시 뜨지 않게
 */
const route = useRoute()
const router = useRouter()

onMounted(() => {
  if (route.query.xError) {
    switchErr.value = 'X 연결을 완료하지 못했습니다. 스위치를 다시 눌러 연결해 주세요.'
    const { xError: _, ...rest } = route.query
    router.replace({ query: rest })
  }
  loadStatus()
})
</script>

<template>
  <p v-if="status === 'missing'" class="notice">
    X 연동 API(<code>GET /integrations/x</code>)가 아직 없습니다.
  </p>

  <template v-else>
    <section class="card x-connect">
      <div class="row between">
        <div>
          <strong>X 홈 피드 연동</strong>
          <p class="muted small">
            <template v-if="status === 'on'">@{{ username }} 계정의 홈 타임라인을 보여줍니다.</template>
            <template v-else>연동하면 X 에서 팔로우하는 사람들의 글을 여기서 볼 수 있어요.</template>
          </p>
        </div>
        <!-- 체크박스는 누르는 즉시 모양이 바뀌어 실패했을 때 서버 상태와 어긋난다. 상태는 응답으로만 바꾼다 -->
        <button
          type="button"
          role="switch"
          class="switch"
          :class="{ on: status === 'on' }"
          :aria-checked="status === 'on'"
          :disabled="switching || status === 'loading'"
          aria-label="X 연동"
          @click="onToggle"
        >
          <span class="knob" aria-hidden="true"></span>
        </button>
      </div>
      <p v-if="switchErr" class="error">{{ switchErr }}</p>
    </section>

    <template v-if="status === 'on'">
      <div class="row between">
        <h2>X 타임라인</h2>
        <!-- 자동 새로고침 없음. 캐시(60초) 안에서는 같은 목록이 온다 -->
        <button class="btn ghost" :disabled="loading" @click="load(true)">새로고침</button>
      </div>

      <article v-for="p in items" :key="p.id" class="card x-post">
        <span class="avatar x-avatar" aria-hidden="true">
          <img v-if="p.author.profileImageUrl" :src="p.author.profileImageUrl" alt="" referrerpolicy="no-referrer" />
          <template v-else>{{ initialOf(p) }}</template>
        </span>
        <div class="x-body">
          <div class="x-head">
            <!-- 작성자 정보가 빠진 글(정지·비공개 계정 등)은 서버가 id 만 채워 보낸다 -->
            <strong>{{ p.author.name || p.author.username || '알 수 없는 사용자' }}</strong>
            <span v-if="p.author.username" class="muted">@{{ p.author.username }}</span>
            <span class="muted">·</span>
            <span class="muted" :title="fullDate(p.createdAt)">{{ timeAgo(p.createdAt) }}</span>
            <span class="x-badge" title="X 에서 가져온 글">X</span>
          </div>
          <p class="x-text">{{ p.text }}</p>
          <a v-if="p.url" :href="p.url" target="_blank" rel="noopener noreferrer" class="small">X 에서 보기 ↗</a>
        </div>
      </article>

      <div v-if="error" class="card center">
        <p class="error">{{ error.message }}</p>
        <button v-if="error.code !== 'X_RATE_LIMITED'" class="btn" :disabled="loading" @click="load(items.length === 0)">
          다시 시도
        </button>
      </div>

      <p v-if="!loading && !error && !items.length" class="muted center">X 타임라인에 글이 없습니다.</p>
      <p v-if="loading && !items.length" class="muted center">불러오는 중…</p>

      <div class="center">
        <button v-if="nextCursor && !error" class="btn" :disabled="loading" @click="load(false)">
          {{ loading ? '불러오는 중…' : '더 보기' }}
        </button>
      </div>
    </template>
  </template>
</template>
