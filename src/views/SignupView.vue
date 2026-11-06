<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { errorMessage } from '@/api/http'

const auth = useAuthStore()
const router = useRouter()
const form = reactive({ email: '', password: '', nickname: '' })
const error = ref('')
const loading = ref(false)

async function submit() {
  loading.value = true
  error.value = ''
  try {
    await auth.signup(form.email, form.password, form.nickname)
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
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn primary" :disabled="loading">{{ loading ? '가입 중…' : '가입하고 시작하기' }}</button>
    </form>
    <p class="muted">이미 계정이 있나요? <RouterLink to="/login">로그인</RouterLink></p>
  </section>
</template>
