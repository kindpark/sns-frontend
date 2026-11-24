import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { userApi } from '@/api'
import type { CurrentUser } from '@/api/types'

/**
 * 토큰은 httpOnly 쿠키에 있어 JavaScript 로 읽을 수 없다.
 * 로그인 여부는 서버의 GET /users/me 응답으로 판단한다.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<CurrentUser | null>(null)
  const isAuthenticated = computed(() => user.value !== null)
  let restoring: Promise<void> | null = null

  async function fetchMe() {
    const { data } = await userApi.me()
    user.value = data
  }

  /** 새로고침 직후 쿠키로 로그인 상태를 복원한다. 라우터 가드가 호출하며 실제 요청은 한 번만 보낸다. */
  function restore() {
    restoring ??= fetchMe().catch(() => {
      user.value = null
    })
    return restoring
  }

  async function login(email: string, password: string) {
    await userApi.login(email, password)
    await fetchMe()
  }

  async function signup(email: string, password: string, nickname: string, handle: string) {
    await userApi.signup(email, password, nickname, handle)
    await login(email, password)
  }

  /** 실패하면 쿠키가 남아 있으므로 로그인 상태를 유지하고 예외를 호출한 쪽에 넘긴다. */
  async function logout() {
    await userApi.logout()
    clear()
  }

  /** 회원 탈퇴. 실패(비밀번호 틀림 등)하면 로그인 상태를 유지하고 예외를 넘긴다 */
  async function withdraw(password: string) {
    await userApi.withdraw(password)
    clear()
  }

  /** 서버 호출 없이 화면의 로그인 상태만 비운다. 401 처리에서 사용한다. */
  function clear() {
    user.value = null
  }

  /** 프로필 수정 후 상단 바의 닉네임 등을 바로 맞춘다 */
  function patchUser(changes: Partial<CurrentUser>) {
    if (user.value) user.value = { ...user.value, ...changes }
  }

  return { user, isAuthenticated, restore, login, signup, logout, withdraw, clear, patchUser }
})
