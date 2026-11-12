<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { userApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { Profile, ProfileUpdate } from '@/api/types'
import UserAvatar from '@/components/UserAvatar.vue'

/**
 * 프로필 수정 (X 의 "프로필 수정" 창). PATCH /users/me 에 바뀐 필드만 보낸다.
 * 규칙은 API_SPEC §8.3: handle 4~15자 [a-z0-9_], 이름 50자, 소개 255자. 이미지는 업로드 대신 URL.
 */
const props = defineProps<{ profile: Profile }>()
const emit = defineEmits<{ close: []; saved: [changes: ProfileUpdate, server: Profile | null] }>()

const dlg = ref<HTMLDialogElement | null>(null)
onMounted(() => dlg.value?.showModal())

const p = props.profile
const form = reactive({
  nickname: p.nickname,
  handle: p.handle ?? '',
  bio: p.bio ?? '',
  profileImageUrl: p.profileImageUrl ?? '',
  bannerImageUrl: p.bannerImageUrl ?? ''
})

const HANDLE_RE = /^[a-z0-9_]{4,15}$/
const URL_RE = /^https?:\/\//i
const orNull = (s: string) => s.trim() || null

const problems = computed(() => {
  const list: string[] = []
  const nickname = form.nickname.trim()
  if (!nickname) list.push('이름을 입력하세요.')
  else if (nickname.length > 50) list.push('이름은 50자 이하로 입력하세요.')
  const handle = form.handle.trim()
  if (!handle && p.handle) list.push('@아이디는 비울 수 없습니다.')
  else if (handle && !HANDLE_RE.test(handle)) list.push('@아이디는 4~15자의 영문 소문자, 숫자, _ 만 쓸 수 있습니다.')
  if (form.bio.trim().length > 255) list.push('소개는 255자 이하로 입력하세요.')
  for (const url of [form.profileImageUrl, form.bannerImageUrl]) {
    if (url.trim() && !URL_RE.test(url.trim())) {
      list.push('이미지 주소는 http:// 또는 https:// 로 시작해야 합니다.')
      break
    }
  }
  return list
})

const changes = computed<ProfileUpdate>(() => {
  const c: ProfileUpdate = {}
  if (form.nickname.trim() !== p.nickname) c.nickname = form.nickname.trim()
  if (orNull(form.handle) !== (p.handle ?? null)) c.handle = orNull(form.handle)
  if (orNull(form.bio) !== (p.bio ?? null)) c.bio = orNull(form.bio)
  if (orNull(form.profileImageUrl) !== (p.profileImageUrl ?? null)) c.profileImageUrl = orNull(form.profileImageUrl)
  if (orNull(form.bannerImageUrl) !== (p.bannerImageUrl ?? null)) c.bannerImageUrl = orNull(form.bannerImageUrl)
  return c
})
const dirty = computed(() => Object.keys(changes.value).length > 0)

const saving = ref(false)
const error = ref('')

async function save() {
  if (saving.value || problems.value.length || !dirty.value) return
  saving.value = true
  error.value = ''
  try {
    const { data } = await userApi.updateMe(changes.value)
    // 응답으로 프로필을 돌려주면 그것을, 아니면(빈 본문 등) 보낸 값을 그대로 반영한다
    const server = data && typeof data === 'object' && 'id' in data ? data : null
    emit('saved', changes.value, server)
    close()
  } catch (e) {
    error.value = isMissingApi(e) ? '백엔드에 프로필 수정 API(PATCH /users/me)가 아직 없습니다.' : errorMessage(e)
  } finally {
    saving.value = false
  }
}

function close() {
  dlg.value?.close() // 네이티브 close 이벤트가 emit('close') 를 부른다 (Esc 로 닫아도 같음)
}
function onBackdrop(e: MouseEvent) {
  if (e.target === dlg.value) close()
}
</script>

<template>
  <dialog ref="dlg" class="dialog" aria-labelledby="edit-title" @close="emit('close')" @click="onBackdrop">
    <form class="dialog-body" @submit.prevent="save">
      <div class="dialog-head">
        <button type="button" class="btn ghost icon" aria-label="닫기" @click="close">✕</button>
        <h2 id="edit-title">프로필 수정</h2>
        <button class="btn primary" :disabled="saving || !dirty || problems.length > 0">
          {{ saving ? '저장 중…' : '저장' }}
        </button>
      </div>

      <div class="banner">
        <img v-if="form.bannerImageUrl.trim()" :src="form.bannerImageUrl.trim()" alt="" referrerpolicy="no-referrer" />
      </div>
      <UserAvatar
        class="profile-avatar"
        :user-id="profile.id"
        :size="72"
        :src="form.profileImageUrl.trim() || null"
        :name="form.nickname || profile.nickname"
      />

      <label>
        이름
        <input v-model="form.nickname" maxlength="50" autocomplete="nickname" required />
      </label>
      <label>
        @아이디
        <input
          v-model.trim="form.handle"
          maxlength="15"
          autocomplete="off"
          autocapitalize="none"
          spellcheck="false"
          placeholder="영문 소문자·숫자·_ 4~15자"
        />
      </label>
      <label>
        소개
        <textarea v-model="form.bio" rows="3" maxlength="255" />
        <small>{{ form.bio.trim().length }}/255</small>
      </label>
      <label>
        프로필 사진 URL
        <input v-model="form.profileImageUrl" type="url" maxlength="500" placeholder="https://…" />
      </label>
      <label>
        배너 이미지 URL
        <input v-model="form.bannerImageUrl" type="url" maxlength="500" placeholder="https://…" />
      </label>

      <ul v-if="problems.length" class="error-list">
        <li v-for="m in problems" :key="m" class="error">{{ m }}</li>
      </ul>
      <p v-if="error" class="error">{{ error }}</p>
    </form>
  </dialog>
</template>
