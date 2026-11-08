import { http } from './http'
import type { CommentItem, CommentPage, CurrentUser, FeedResponse, FindIdResponse, Post, PublicUser } from './types'

export const userApi = {
  signup: (email: string, password: string, nickname: string) =>
    http.post('/users/signup', { email, password, nickname }),
  /** 성공하면 서버가 httpOnly 쿠키를 설정한다. 응답 본문은 사용하지 않는다. */
  login: (email: string, password: string) => http.post('/users/login', { email, password }),
  /** httpOnly 쿠키는 JavaScript 로 지울 수 없어 서버가 삭제해야 한다. */
  logout: () => http.post('/users/logout'),
  me: () => http.get<CurrentUser>('/users/me'),
  /** 닉네임으로 가입 이메일 찾기. 닉네임은 중복될 수 있어 마스킹된 이메일 목록을 받는다. */
  findId: (nickname: string) => http.post<FindIdResponse>('/users/find-id', { nickname }),
  /** 재설정 메일 요청. 가입 여부와 상관없이 같은 응답이 온다. */
  requestPasswordReset: (email: string) => http.post('/users/password-reset', { email }),
  confirmPasswordReset: (token: string, newPassword: string) =>
    http.post('/users/password-reset/confirm', { token, newPassword }),
  /** 닉네임 일괄 조회 (최대 100개) */
  getUsers: (ids: number[]) => http.get<PublicUser[]>('/users', { params: { ids: ids.join(',') } }),
  toggleFollow: (targetUserId: number) =>
    http.post<{ following: boolean }>(`/follows/${targetUserId}`)
}

export const postApi = {
  create: (content: string, imageUrl?: string) =>
    http.post<Post>('/posts', { content, imageUrl: imageUrl || null }),
  get: (id: number) => http.get<Post>(`/posts/${id}`),
  toggleLike: (id: number) => http.post<{ liked: boolean }>(`/posts/${id}/likes`),
  comments: (id: number, cursor: number | null, size = 20) =>
    http.get<CommentPage>(`/posts/${id}/comments`, { params: { cursor: cursor ?? undefined, size } }),
  comment: (id: number, content: string) =>
    http.post<CommentItem>(`/posts/${id}/comments`, { content })
}

export const feedApi = {
  list: (cursor: number | null, size = 20) =>
    http.get<FeedResponse>('/feeds', { params: { cursor: cursor ?? undefined, size } })
}
