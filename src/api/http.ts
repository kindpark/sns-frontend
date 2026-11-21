import axios, { AxiosError } from 'axios'
import { useAuthStore } from '@/stores/auth'
import type { ApiErrorBody } from './types'

export const http = axios.create({ baseURL: '/api/v1', timeout: 10000 })

// 쿠키는 같은 출처 요청에 브라우저가 자동으로 붙인다. (개발 시에는 Vite 프록시, 배포 시에는 Nginx 가 같은 출처로 묶어 준다)
http.interceptors.response.use(
  (res) => res,
  (error: AxiosError<ApiErrorBody>) => {
    const isLogin = error.config?.url?.includes('/users/login')
    // X_TOKEN_EXPIRED 도 401 이지만 "X 연동이 만료"라는 뜻이지 우리 로그인이 풀린 게 아니다 (§14.3)
    const isExternal = error.response?.data?.code === 'X_TOKEN_EXPIRED'
    if (error.response?.status === 401 && !isLogin && !isExternal) {
      // 쿠키 없음/토큰 만료: 상태를 비우면 App.vue 의 watcher 가 로그인 화면으로 보낸다
      // logout() 은 서버를 다시 호출하므로 여기서 쓰지 않는다
      useAuthStore().clear()
    }
    return Promise.reject(error)
  }
)

/**
 * 백엔드에 아직 없는 API 인지. 없는 경로는 Spring 이 404 NOT_FOUND 로 답한다.
 * 같은 404 라도 USER_NOT_FOUND 처럼 도메인 코드가 오면 "API 는 있는데 대상이 없음"이라 구분한다.
 */
export function isMissingApi(e: unknown): boolean {
  if (!axios.isAxiosError<ApiErrorBody>(e)) return false
  const status = e.response?.status
  if (status === 405) return true
  if (status !== 404) return false
  const code = e.response?.data?.code
  return !code || code === 'NOT_FOUND'
}

/** 서버의 공통 에러 포맷(code, message, status)에서 사용자에게 보여줄 메시지를 꺼낸다. */
export function errorMessage(e: unknown): string {
  if (axios.isAxiosError<ApiErrorBody>(e)) {
    if (e.response?.data?.message) return e.response.data.message
    if (e.code === 'ECONNABORTED') return '요청 시간이 초과되었습니다.'
    if (!e.response) return '서버에 연결할 수 없습니다.'
  }
  return '알 수 없는 오류가 발생했습니다.'
}
