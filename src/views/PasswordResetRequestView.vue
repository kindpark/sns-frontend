<script setup lang="ts">
import { ref } from 'vue'
import { userApi } from '@/api'
import { errorMessage } from '@/api/http'

const email = ref('')
const sent = ref(false)
const error = ref('')
const loading = ref(false)

async function submit() {
  loading.value = true
  error.value = ''
  sent.value = false
  try {
    await userApi.requestPasswordReset(email.value)
    sent.value = true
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
    <p class="muted">가입한 이메일로 비밀번호 재설정 링크를 보내 드립니다.</p>
    <form @submit.prevent="submit">
      <label>이메일<input v-model.trim="email" type="email" autocomplete="username" maxlength="100" required /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <!-- 가입 여부가 드러나지 않도록 서버 응답과 상관없이 같은 문구를 보여 준다 -->
      <p v-if="sent" class="ok">가입된 이메일이라면 재설정 링크를 보냈습니다. 15분 안에 메일을 확인해 주세요.</p>
      <button class="btn primary" :disabled="loading">{{ loading ? '보내는 중…' : sent ? '다시 보내기' : '재설정 메일 보내기' }}</button>
    </form>
    <p class="muted">
      <RouterLink to="/login">로그인</RouterLink> · <RouterLink to="/find-id">아이디 찾기</RouterLink>
    </p>
  </section>
</template>
