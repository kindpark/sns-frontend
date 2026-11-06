import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { userApi } from '@/api'

interface TokenUser {
  id: number
  nickname: string
  exp: number
}

const TOKEN_KEY = 'sns.token'

function decode(token: string): TokenUser | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
    const claims = JSON.parse(new TextDecoder().decode(bytes))
    const user: TokenUser = { id: Number(claims.sub), nickname: claims.nickname ?? '', exp: claims.exp }
    if (!Number.isFinite(user.id) || user.exp * 1000 <= Date.now()) return null
    return user
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', () => {
  const stored = localStorage.getItem(TOKEN_KEY)
  const token = ref<string | null>(stored && decode(stored) ? stored : null)
  if (!token.value) localStorage.removeItem(TOKEN_KEY)

  const user = computed(() => (token.value ? decode(token.value) : null))
  const isAuthenticated = computed(() => user.value !== null)

  async function login(email: string, password: string) {
    const { data } = await userApi.login(email, password)
    token.value = data.accessToken
    localStorage.setItem(TOKEN_KEY, data.accessToken)
  }

  async function signup(email: string, password: string, nickname: string) {
    await userApi.signup(email, password, nickname)
    await login(email, password)
  }

  function logout() {
    token.value = null
    localStorage.removeItem(TOKEN_KEY)
  }

  return { token, user, isAuthenticated, login, signup, logout }
})
