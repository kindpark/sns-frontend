import axios, { AxiosError } from 'axios'
import { useAuthStore } from '@/stores/auth'
import type { ApiErrorBody } from './types'

export const http = axios.create({ baseURL: '/api/v1', timeout: 10000 })

http.interceptors.request.use((config) => {
  const token = useAuthStore().token
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

http.interceptors.response.use(
  (res) => res,
  (error: AxiosError<ApiErrorBody>) => {
    const isLogin = error.config?.url?.includes('/users/login')
    if (error.response?.status === 401 && !isLogin) {
      // 토큰 만료/위조: 로그아웃하면 App.vue 의 watcher 가 로그인 화면으로 보낸다
      useAuthStore().logout()
    }
    return Promise.reject(error)
  }
)

/** 서버의 공통 에러 포맷(code, message, status)에서 사용자에게 보여줄 메시지를 꺼낸다. */
export function errorMessage(e: unknown): string {
  if (axios.isAxiosError<ApiErrorBody>(e)) {
    if (e.response?.data?.message) return e.response.data.message
    if (e.code === 'ECONNABORTED') return '요청 시간이 초과되었습니다.'
    if (!e.response) return '서버에 연결할 수 없습니다.'
  }
  return '알 수 없는 오류가 발생했습니다.'
}
