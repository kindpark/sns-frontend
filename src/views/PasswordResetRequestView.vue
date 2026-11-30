<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { userApi } from '@/api'
import { errorMessage } from '@/api/http'

const router = useRouter()

const email = ref('')
const nickname = ref('')
const error = ref('')
const loading = ref(false)

// 1단계: 이메일 + 닉네임으로 본인 확인. 맞으면 받은 토큰을 들고 새 비밀번호 화면으로 바로 간다.
// 토큰은 # 뒤에 실어 보낸다: 새 비밀번호 화면이 메일 링크와 같은 형식(#token=...)을 그대로 읽고,
// # 뒤는 서버로 전송되지 않으며, 그 화면이 읽자마자 주소창에서 지운다.
async function submit() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await userApi.requestPasswordReset(email.value, nickname.value)
    await router.push({ name: 'password-reset-confirm', hash: `#token=${encodeURIComponent(data.token)}` })
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="card auth">
    <h1>비밀번호 찾기</h1>
    <p class="muted">가입한 이메일과 닉네임을 입력하면 새 비밀번호를 설정할 수 있습니다.</p>
    <form @submit.prevent="submit">
      <label>이메일<input v-model.trim="email" type="email" autocomplete="username" maxlength="100" required /></label>
      <label>닉네임<input v-model.trim="nickname" type="text" autocomplete="nickname" maxlength="50" required /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn primary" :disabled="loading">{{ loading ? '확인 중…' : '다음' }}</button>
    </form>
    <p class="muted">
      <RouterLink to="/login">로그인</RouterLink> · <RouterLink to="/find-id">아이디 찾기</RouterLink>
    </p>
  </section>
</template>
