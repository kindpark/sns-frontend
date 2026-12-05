import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '@/stores/auth'
import type { ApiErrorBody } from './types'

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    /** refresh 후 한 번 다시 보낸 요청. 또 401 이면 더 시도하지 않는다 */
    _retried?: boolean
  }
}

export const http = axios.create({ baseURL: '/api/v1', timeout: 10000 })

/**
 * refresh 전용 클라이언트. http 의 인터셉터를 타지 않게 따로 둔다.
 * (http 로 보내면 refresh 자체의 401 이 다시 refresh 를 부르는 고리가 생긴다)
 */
const bare = axios.create({ baseURL: '/api/v1', timeout: 10000 })

/**
 * refresh 결과
 * - ok: 새 쿠키를 받음
 * - expired: 서버가 401 로 거절 (만료·이미 사용·폐기됨) → 로그인을 다시 해야 한다
 * - unavailable: 서버가 503(AUTH_STORE_UNAVAILABLE 등)이거나 응답이 없음 → 로그인은 그대로 두고 에러만 보여 준다
 */
export type RefreshResult = { status: 'ok' } | { status: 'expired' } | { status: 'unavailable'; error: unknown }

/** 진행 중인 refresh. 여러 요청이 동시에 401 을 받아도 서버에는 한 번만 보낸다 */
let refreshing: Promise<RefreshResult> | null = null

/**
 * refresh 쿠키로 access 를 다시 받는다. 성공하면 서버가 두 쿠키를 새로 심는다.
 * refresh 토큰은 한 번 쓰면 폐기되므로(로테이션) 동시에 두 번 보내면 두 번째가 401 이 된다.
 * 그래서 진행 중인 요청이 있으면 그 결과를 같이 기다린다.
 *
 * 401 과 그 밖의 실패를 나누는 이유: 토큰 저장소(Redis)가 잠깐 죽었을 때 서버는 503 을 준다.
 * 이걸 401 처럼 다루면 장애 한 번에 모든 사용자가 로그아웃된다.
 */
export function refreshSession(): Promise<RefreshResult> {
  refreshing ??= bare
    .post('/users/refresh')
    .then((): RefreshResult => ({ status: 'ok' }))
    .catch((e: unknown): RefreshResult =>
      axios.isAxiosError(e) && e.response?.status === 401 ? { status: 'expired' } : { status: 'unavailable', error: e }
    )
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/** refresh 를 시도하면 안 되는 요청: 로그인·refresh·로그아웃 자체 */
function skipsRefresh(url: string | undefined): boolean {
  return !!url && ['/users/login', '/users/refresh', '/users/logout'].some((p) => url.includes(p))
}

// 쿠키는 같은 출처 요청에 브라우저가 자동으로 붙인다. (개발 시에는 Vite 프록시, 배포 시에는 Nginx 가 같은 출처로 묶어 준다)
http.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as InternalAxiosRequestConfig | undefined
    // X_TOKEN_EXPIRED 도 401 이지만 "X 연동이 만료"라는 뜻이지 우리 로그인이 풀린 게 아니다 (§14.3)
    const isExternal = error.response?.data?.code === 'X_TOKEN_EXPIRED'
    if (error.response?.status !== 401 || isExternal || !config || skipsRefresh(config.url)) {
      return Promise.reject(error)
    }

    // access 만료: refresh 한 번 → 성공하면 원래 요청을 한 번만 다시 보낸다
    if (!config._retried) {
      const result = await refreshSession()
      if (result.status === 'ok') {
        config._retried = true
        return http(config)
      }
      // 일시 장애: 로그인 상태는 두고, 화면에는 refresh 쪽 에러(예: "일시적으로 로그인 정보를 확인할 수 없습니다")를 보여 준다
      if (result.status === 'unavailable') return Promise.reject(result.error)
    }

    // refresh 도 실패(만료·이미 사용·로그아웃됨): 상태를 비우면 App.vue 의 watcher 가 로그인 화면으로 보낸다
    // logout() 은 서버를 다시 호출하므로 여기서 쓰지 않는다
    useAuthStore().clear()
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
