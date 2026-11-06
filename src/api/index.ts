import { http } from './http'
import type { CommentItem, CommentPage, FeedResponse, Post, PublicUser } from './types'

export const userApi = {
  signup: (email: string, password: string, nickname: string) =>
    http.post('/users/signup', { email, password, nickname }),
  login: (email: string, password: string) =>
    http.post<{ accessToken: string; tokenType: string }>('/users/login', { email, password }),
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
