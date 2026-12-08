<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { errorMessage } from '@/api/http'
import { PASSWORD_RESET_ENABLED } from '@/config/features'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const form = reactive({ email: '', password: '' })
const error = ref('')
const loading = ref(false)

async function submit() {
  loading.value = true
  error.value = ''
  try {
    await auth.login(form.email, form.password)
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
      ? route.query.redirect
      : '/'
    router.replace(redirect)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="card auth">
    <h1>로그인</h1>
    <form @submit.prevent="submit">
      <label>이메일<input v-model.trim="form.email" type="email" autocomplete="username" required /></label>
      <label>비밀번호<input v-model="form.password" type="password" autocomplete="current-password" required /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn primary" :disabled="loading">{{ loading ? '로그인 중…' : '로그인' }}</button>
    </form>
    <p class="muted">계정이 없나요? <RouterLink to="/signup">회원가입</RouterLink></p>
    <p class="muted">
      <RouterLink to="/find-id">아이디 찾기</RouterLink>
      <!-- 비밀번호 찾기는 보안 문제로 임시로 숨김 (@/config/features.ts) -->
      <template v-if="PASSWORD_RESET_ENABLED"> · <RouterLink to="/password-reset">비밀번호 찾기</RouterLink></template>
    </p>
  </section>
</template>
