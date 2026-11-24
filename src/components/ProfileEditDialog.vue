<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { userApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import type { Profile, ProfileUpdate } from '@/api/types'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { handleError } from '@/utils/handle'
import { IMAGE_TYPES, useImageInput } from '@/utils/useImageInput'

/**
 * 프로필 수정 (X 의 "프로필 수정" 창). PATCH /users/me 에 바뀐 필드만 보낸다.
 * 규칙은 API_SPEC §8.3: handle 4~15자 [a-z0-9_], 첫 글자 영문, 이름 50자, 소개 255자.
 * 프로필·배경 사진은 글쓰기 창과 같은 방식으로 넣는다 (utils/useImageInput):
 * 사진 위에 끌어다 놓기, 📷 로 파일 고르기, 주소 칸에 붙여넣기(이미지 파일이면 업로드) 또는 주소 입력.
 */
const props = defineProps<{ profile: Profile }>()
const emit = defineEmits<{ close: []; saved: [changes: ProfileUpdate, server: Profile | null] }>()

const dlg = ref<HTMLDialogElement | null>(null)
onMounted(() => dlg.value?.showModal())

const p = props.profile
const form = reactive({
  nickname: p.nickname,
  handle: p.handle ?? '',
  bio: p.bio ?? ''
})

const MAX_URL = 500 // users.profile_image_url / banner_image_url 컬럼 길이
const avatar = useImageInput({ maxUrl: MAX_URL, initial: p.profileImageUrl })
const banner = useImageInput({ maxUrl: MAX_URL, initial: p.bannerImageUrl })
const avatarFile = ref<HTMLInputElement | null>(null)
const bannerFile = ref<HTMLInputElement | null>(null)
const uploading = computed(() => avatar.uploading.value || banner.uploading.value)

const orNull = (s: string) => s.trim() || null

const problems = computed(() => {
  const list: string[] = []
  const nickname = form.nickname.trim()
  if (!nickname) list.push('이름을 입력하세요.')
  else if (nickname.length > 50) list.push('이름은 50자 이하로 입력하세요.')
  const handle = form.handle.trim()
  if (!handle && p.handle) list.push('@아이디는 비울 수 없습니다.')
  else if (handle && handle !== p.handle) {
    // 안 바꾼 아이디는 검사하지 않는다 (규칙이 생기기 전 아이디도 다른 항목은 수정할 수 있게)
    const bad = handleError(handle)
    if (bad) list.push(bad)
  }
  if (form.bio.trim().length > 255) list.push('소개는 255자 이하로 입력하세요.')
  if (avatar.error.value) list.push(`프로필 사진: ${avatar.error.value}`)
  if (banner.error.value) list.push(`배경 사진: ${banner.error.value}`)
  return list
})

const changes = computed<ProfileUpdate>(() => {
  const c: ProfileUpdate = {}
  if (form.nickname.trim() !== p.nickname) c.nickname = form.nickname.trim()
  if (orNull(form.handle) !== (p.handle ?? null)) c.handle = orNull(form.handle)
  if (orNull(form.bio) !== (p.bio ?? null)) c.bio = orNull(form.bio)
  if (avatar.url.value !== (p.profileImageUrl ?? null)) c.profileImageUrl = avatar.url.value
  if (banner.url.value !== (p.bannerImageUrl ?? null)) c.bannerImageUrl = banner.url.value
  return c
})
const dirty = computed(() => Object.keys(changes.value).length > 0)

/**
 * 서버로 보낼 본문. PATCH 에서 null 은 "그대로 두기"라서, 지운 필드(bio·사진)는 빈 문자열로 보낸다 (§8.3).
 * 화면(changes)에는 지운 값을 null 로 둔다.
 */
const request = computed<Record<string, string>>(() => {
  const body: Record<string, string> = {}
  for (const [k, v] of Object.entries(changes.value)) body[k] = v ?? ''
  return body
})

const saving = ref(false)
const error = ref('')

async function save() {
  if (saving.value || uploading.value || problems.value.length || !dirty.value) return
  saving.value = true
  error.value = ''
  try {
    const { data } = await userApi.updateMe(request.value as ProfileUpdate)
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

// ---- 계정 삭제 (§4.4) ----
const router = useRouter()
const auth = useAuthStore()
const withdrawOpen = ref(false)
const withdrawPassword = ref('')
const withdrawing = ref(false)
const withdrawError = ref('')

async function withdraw() {
  if (withdrawing.value || !withdrawPassword.value) return
  if (!window.confirm('계정을 삭제하면 글·좋아요·팔로우가 모두 사라지고 되돌릴 수 없습니다. 삭제할까요?')) return
  withdrawing.value = true
  withdrawError.value = ''
  try {
    await auth.withdraw(withdrawPassword.value)
    close()
    await router.replace({ name: 'login' })
  } catch (e) {
    withdrawError.value = isMissingApi(e) ? '백엔드에 회원 탈퇴 API(DELETE /users/me)가 아직 없습니다.' : errorMessage(e)
  } finally {
    withdrawPassword.value = ''
    withdrawing.value = false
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
        <button class="btn primary" :disabled="saving || uploading || !dirty || problems.length > 0">
          {{ uploading ? '업로드 중…' : saving ? '저장 중…' : '저장' }}
        </button>
      </div>

      <!-- 배경 사진: 끌어다 놓기 / 📷 / ✕ -->
      <div class="banner image-drop" :class="{ dragging: banner.dragging.value }" v-on="banner.dragHandlers">
        <img v-if="banner.previewSrc.value" :src="banner.previewSrc.value" alt="" referrerpolicy="no-referrer" />
        <div class="image-tools">
          <button type="button" class="btn icon image-tool" title="배경 사진 올리기" aria-label="배경 사진 올리기" @click="bannerFile?.click()">📷</button>
          <button
            v-if="banner.url.value || banner.uploading.value"
            type="button"
            class="btn icon image-tool"
            title="배경 사진 빼기"
            aria-label="배경 사진 빼기"
            @click="banner.clear"
          >
            ✕
          </button>
        </div>
        <div v-if="banner.uploading.value" class="upload-bar" role="progressbar" :aria-valuenow="banner.progress.value" aria-valuemin="0" aria-valuemax="100">
          <span :style="{ width: `${banner.progress.value}%` }" />
        </div>
        <div v-if="banner.dragging.value" class="drop-overlay" aria-hidden="true">배경 사진으로 놓기</div>
        <input ref="bannerFile" type="file" :accept="IMAGE_TYPES.join(',')" hidden @change="banner.onPick" />
      </div>

      <!-- 프로필 사진: 끌어다 놓기 / 📷 -->
      <div class="avatar-drop image-drop" :class="{ dragging: avatar.dragging.value }" v-on="avatar.dragHandlers">
        <UserAvatar
          class="profile-avatar"
          :user-id="profile.id"
          :size="72"
          :src="avatar.previewSrc.value"
          :name="form.nickname || profile.nickname"
        />
        <button type="button" class="btn icon image-tool avatar-tool" title="프로필 사진 올리기" aria-label="프로필 사진 올리기" @click="avatarFile?.click()">📷</button>
        <div v-if="avatar.uploading.value" class="upload-bar" role="progressbar" :aria-valuenow="avatar.progress.value" aria-valuemin="0" aria-valuemax="100">
          <span :style="{ width: `${avatar.progress.value}%` }" />
        </div>
        <div v-if="avatar.dragging.value" class="drop-overlay round" aria-hidden="true">놓기</div>
        <input ref="avatarFile" type="file" :accept="IMAGE_TYPES.join(',')" hidden @change="avatar.onPick" />
      </div>
      <small class="muted">사진 위에 이미지를 끌어다 놓거나, 📷 로 고르거나, 아래 주소 칸에 붙여넣을 수 있어요</small>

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
        프로필 사진 주소
        <input
          :value="avatar.url.value ?? ''"
          type="text"
          inputmode="url"
          :maxlength="MAX_URL"
          placeholder="https://… (이미지를 붙여넣으면 업로드)"
          @change="avatar.setUrl(($event.target as HTMLInputElement).value)"
          @paste="avatar.onPaste"
        />
      </label>
      <label>
        배경 사진 주소
        <input
          :value="banner.url.value ?? ''"
          type="text"
          inputmode="url"
          :maxlength="MAX_URL"
          placeholder="https://… (이미지를 붙여넣으면 업로드)"
          @change="banner.setUrl(($event.target as HTMLInputElement).value)"
          @paste="banner.onPaste"
        />
      </label>

      <ul v-if="problems.length" class="error-list">
        <li v-for="m in problems" :key="m" class="error">{{ m }}</li>
      </ul>
      <p v-if="error" class="error">{{ error }}</p>

      <section class="danger-zone">
        <button v-if="!withdrawOpen" type="button" class="btn ghost danger-link" @click="withdrawOpen = true">계정 삭제</button>
        <template v-else>
          <p class="muted">계정을 삭제하려면 비밀번호를 입력하세요. 글·좋아요·재게시·팔로우가 모두 삭제됩니다.</p>
          <div class="row">
            <input
              v-model="withdrawPassword"
              type="password"
              autocomplete="current-password"
              placeholder="비밀번호"
              @keydown.enter.prevent="withdraw"
            />
            <button type="button" class="btn danger" :disabled="withdrawing || !withdrawPassword" @click="withdraw">
              {{ withdrawing ? '삭제 중…' : '탈퇴' }}
            </button>
            <button type="button" class="btn ghost" @click="withdrawOpen = false; withdrawError = ''">취소</button>
          </div>
          <p v-if="withdrawError" class="error">{{ withdrawError }}</p>
        </template>
      </section>
    </form>
  </dialog>
</template>
