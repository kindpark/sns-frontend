<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { userApi } from '@/api'
import { errorMessage } from '@/api/http'

const route = useRoute()
const router = useRouter()

const token = ref<string | null>(null)
const password = ref('')
const passwordConfirm = ref('')
const error = ref('')
const loading = ref(false)
const done = ref(false)

// 토큰은 URL 의 # 뒤에 있다. # 뒤는 서버로 전송되지 않아 서버 로그와 Referer 에 남지 않는다.
// 이 화면에 있는 채로 다른 링크를 열면 # 뒤만 바뀌어 화면이 재사용되므로, 마운트 시점이 아니라 hash 변화를 본다.
watch(
  () => route.hash,
  (hash) => {
    if (!hash) return
    token.value = new URLSearchParams(hash.slice(1)).get('token')
    password.value = ''
    passwordConfirm.value = ''
    error.value = ''
    done.value = false
    // 브라우저 주소창과 방문 기록에서도 토큰을 지운다
    router.replace({ name: 'password-reset-confirm' })
  },
  { immediate: true }
)

async function submit() {
  error.value = ''
  if (password.value !== passwordConfirm.value) {
    error.value = '비밀번호가 서로 다릅니다.'
    return
  }
  if (!token.value) return
  loading.value = true
  try {
    await userApi.confirmPasswordReset(token.value, password.value)
    done.value = true
    token.value = null
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="card auth">
    <h1>새 비밀번호 설정</h1>

    <template v-if="done">
      <p class="ok">비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.</p>
      <p><RouterLink to="/login">로그인하러 가기</RouterLink></p>
    </template>

    <template v-else-if="!token">
      <p class="error">본인 확인 정보가 없습니다. 비밀번호 찾기에서 이메일과 닉네임을 다시 입력해 주세요.</p>
      <p><RouterLink to="/password-reset">비밀번호 찾기로 가기</RouterLink></p>
    </template>

    <form v-else @submit.prevent="submit">
      <label>
        새 비밀번호 (8자 이상)
        <input v-model="password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required />
      </label>
      <label>
        새 비밀번호 확인
        <input v-model="passwordConfirm" type="password" autocomplete="new-password" minlength="8" maxlength="72" required />
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <!-- 15분이 지났거나 이미 쓴 토큰이면 처음 단계로 돌아갈 길을 보여 준다 -->
      <p v-if="error"><RouterLink to="/password-reset">처음부터 다시 하기</RouterLink></p>
      <button class="btn primary" :disabled="loading">{{ loading ? '변경 중…' : '비밀번호 변경' }}</button>
    </form>
  </section>
</template>
