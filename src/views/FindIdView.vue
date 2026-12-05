<script setup lang="ts">
import { ref } from 'vue'
import { userApi } from '@/api'
import { errorMessage } from '@/api/http'
import { PASSWORD_RESET_ENABLED } from '@/config/features'

const nickname = ref('')
const emails = ref<string[] | null>(null)
const error = ref('')
const loading = ref(false)

async function submit() {
  loading.value = true
  error.value = ''
  emails.value = null
  try {
    const { data } = await userApi.findId(nickname.value)
    emails.value = data.emails
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="card auth">
    <h1>아이디 찾기</h1>
    <form @submit.prevent="submit">
      <label>닉네임<input v-model.trim="nickname" maxlength="50" required /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn primary" :disabled="loading">{{ loading ? '찾는 중…' : '찾기' }}</button>
    </form>

    <template v-if="emails">
      <p v-if="!emails.length" class="muted">해당 닉네임으로 가입된 계정이 없습니다.</p>
      <div v-else>
        <p class="ok">가입된 이메일</p>
        <ul>
          <li v-for="email in emails" :key="email">{{ email }}</li>
        </ul>
      </div>
    </template>

    <p class="muted">
      <RouterLink to="/login">로그인</RouterLink>
      <!-- 비밀번호 찾기는 보안 문제로 임시로 숨김 (@/config/features.ts) -->
      <template v-if="PASSWORD_RESET_ENABLED"> · <RouterLink to="/password-reset">비밀번호 찾기</RouterLink></template>
    </p>
  </section>
</template>
