<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { errorMessage } from '@/api/http'
import { HANDLE_HINT, HANDLE_MAX, handleError, normalizeHandle } from '@/utils/handle'

const auth = useAuthStore()
const router = useRouter()
const form = reactive({ email: '', password: '', nickname: '', handle: '' })
const error = ref('')
const loading = ref(false)

// 입력을 시작한 뒤에만 이유를 보여준다 (빈 칸은 required 가 막는다)
const handleProblem = computed(() => (form.handle.trim() ? handleError(normalizeHandle(form.handle)) : null))

async function submit() {
  const handle = normalizeHandle(form.handle)
  const bad = handleError(handle)
  if (bad) {
    error.value = bad
    return
  }
  loading.value = true
  error.value = ''
  try {
    await auth.signup(form.email, form.password, form.nickname, handle)
    router.replace('/')
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="card auth">
    <h1>회원가입</h1>
    <form @submit.prevent="submit">
      <label>이메일<input v-model.trim="form.email" type="email" autocomplete="username" maxlength="100" required /></label>
      <label>
        비밀번호 (8자 이상)
        <input v-model="form.password" type="password" autocomplete="new-password" minlength="8" maxlength="72" required />
      </label>
      <label>닉네임<input v-model.trim="form.nickname" maxlength="50" required /></label>
      <label>
        @아이디
        <!-- maxlength 는 앞에 @ 를 붙여 쓰는 경우까지 -->
        <input
          v-model="form.handle"
          type="text"
          autocomplete="off"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          :maxlength="HANDLE_MAX + 1"
          placeholder="예: sns_user1"
          aria-describedby="handle-hint"
          :aria-invalid="!!handleProblem"
          required
        />
      </label>
      <p id="handle-hint" :class="handleProblem ? 'error' : 'muted hint'" aria-live="polite">{{ handleProblem ?? HANDLE_HINT }}</p>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn primary" :disabled="loading || !!handleProblem">{{ loading ? '가입 중…' : '가입하고 시작하기' }}</button>
    </form>
    <p class="muted">이미 계정이 있나요? <RouterLink to="/login">로그인</RouterLink></p>
  </section>
</template>
