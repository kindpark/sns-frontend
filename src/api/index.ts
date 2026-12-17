import { http } from './http'
import type {
  ChatMessage,
  ChatMessagePage,
  ChatRoom,
  ChatRoomPage,
  XConnection,
  XTimelinePage,
  CurrentUser,
  FeedResponse,
  FindIdResponse,
  FollowPage,
  LikeUsersPage,
  NotificationPage,
  Post,
  PostPage,
  Profile,
  ProfileTab,
  ProfileUpdate,
  PublicUser
} from './types'

export const userApi = {
  signup: (email: string, password: string, nickname: string, handle: string) =>
    http.post('/users/signup', { email, password, nickname, handle }),
  /** 성공하면 서버가 httpOnly 쿠키를 설정한다. 응답 본문은 사용하지 않는다. */
  login: (email: string, password: string) => http.post('/users/login', { email, password }),
  /** httpOnly 쿠키는 JavaScript 로 지울 수 없어 서버가 삭제해야 한다. */
  logout: () => http.post('/users/logout'),
  /** 회원 탈퇴 (§4.4). 비밀번호를 다시 받는다. 성공하면 서버가 로그인 쿠키를 지운다 */
  withdraw: (password: string) => http.delete('/users/me', { data: { password } }),
  me: () => http.get<CurrentUser>('/users/me'),
  /** 닉네임으로 가입 이메일 찾기. 닉네임은 중복될 수 있어 마스킹된 이메일 목록을 받는다. */
  findId: (nickname: string) => http.post<FindIdResponse>('/users/find-id', { nickname }),
  /**
   * 비밀번호 재설정 1단계: 이메일 + 닉네임으로 본인 확인 → 15분짜리 일회용 토큰.
   * 틀리면 400 INVALID_ACCOUNT_INFO, 이메일당 15분에 5번을 넘으면 429 TOO_MANY_RESET_ATTEMPTS
   */
  requestPasswordReset: (email: string, nickname: string) =>
    http.post<{ token: string }>('/users/password-reset', { email, nickname }),
  /** 2단계: 토큰으로 새 비밀번호 설정. 만료·사용된 토큰은 400 INVALID_RESET_TOKEN */
  confirmPasswordReset: (token: string, newPassword: string) =>
    http.post('/users/password-reset/confirm', { token, newPassword }),
  /** 닉네임 일괄 조회 (최대 100개) */
  getUsers: (ids: number[]) => http.get<PublicUser[]>('/users', { params: { ids: ids.join(',') } }),
  /** @아이디로 사용자 찾기 (API_SPEC §8.3). 없으면 404 USER_NOT_FOUND */
  byHandle: (handle: string) => http.get<PublicUser>(`/users/handle/${encodeURIComponent(handle)}`),
  toggleFollow: (targetUserId: number) =>
    http.post<{ following: boolean }>(`/follows/${targetUserId}`),
  /** 프로필 헤더 (API_SPEC §8.3) */
  profile: (id: number) => http.get<Profile>(`/users/${id}/profile`),
  /** 원글 수 (API_SPEC §8.3). 글은 post-feed 데이터라 프로필 헤더와 따로 받는다. `{ count }` 또는 숫자 */
  postCount: (id: number) => http.get<{ count: number } | number>(`/users/${id}/posts/count`),
  /** 내 프로필 수정. 보낸 필드만 바뀐다 */
  updateMe: (body: ProfileUpdate) => http.patch<Profile>('/users/me', body),
  /** 프로필 탭 목록 (최신순, 커서 페이징) */
  posts: (id: number, tab: ProfileTab, cursor: number | null, size = 20) =>
    http.get<PostPage>(`/users/${id}/posts`, { params: { tab, cursor: cursor ?? undefined, size } }),
  /** 이 사람을 팔로우한 사람들 (공개, 최근 팔로우 순) */
  followers: (id: number, cursor: number | null, size = 20) =>
    http.get<FollowPage>(`/users/${id}/followers`, { params: { cursor: cursor ?? undefined, size } }),
  /** 내가 팔로우한 사람들 (본인만, API_SPEC §8.3) */
  myFollowings: (cursor: number | null, size = 20) =>
    http.get<FollowPage>('/users/me/followings', { params: { cursor: cursor ?? undefined, size } })
}

export const postApi = {
  /** imageUrls 와 첫 장(imageUrl)을 둘 다 보낸다. imageUrls 를 모르는 백엔드도 첫 장은 저장한다 (§6.11) */
  create: (content: string, imageUrls: string[] = []) =>
    http.post<Post>('/posts', { content, imageUrl: imageUrls[0] ?? null, imageUrls }),
  get: (id: number) => http.get<Post>(`/posts/${id}`),
  /** 본인 글 수정 (§6.3). imageUrls 를 보내면 목록 전체를 바꾸므로, 본문만 고칠 때도 지금 이미지를 그대로 보낸다 */
  update: (id: number, content: string, imageUrls: string[]) =>
    http.put<Post>(`/posts/${id}`, { content, imageUrl: imageUrls[0] ?? null, imageUrls }),
  /** 본인 글만 삭제할 수 있다 (남의 글이면 403) */
  remove: (id: number) => http.delete(`/posts/${id}`),
  /** 내가 쓴 글 전체 (원글 + 답글, 페이징 없음). 프로필 탭 API 가 생기기 전의 대체 경로 */
  mine: () => http.get<Post[]>('/posts/me'),
  /** 모든 사용자의 글 전체 (페이징 없음). 다른 사람 프로필 탭의 대체 경로 */
  all: () => http.get<Post[]>('/posts/all'),
  toggleLike: (id: number) => http.post<{ liked: boolean }>(`/posts/${id}/likes`),
  /** 좋아요 누른 사람 id 목록 (§6.7, 최근에 누른 순, 커서 페이징) */
  likeUsers: (id: number, cursor: number | null, size = 20) =>
    http.get<LikeUsersPage>(`/posts/${id}/likes`, { params: { cursor: cursor ?? undefined, size } }),
  /** 재게시 토글 (§6.8). repostCount 는 서버가 업데이트 후 다시 읽은 값 */
  toggleRepost: (id: number) =>
    http.post<{ reposted: boolean; repostCount: number }>(`/posts/${id}/reposts`),
  /** 인용 재게시 작성 (§6.10). 응답은 새로 만들어진 글(quoteId = id) */
  quote: (id: number, content: string, imageUrl?: string | null) =>
    http.post<Post>(`/posts/${id}/quotes`, { content, imageUrl: imageUrl || null }),
  /** 이 글에 직접 달린 답글 목록 (오래된 순, 커서 페이징) */
  replies: (id: number, cursor: number | null, size = 20) =>
    http.get<PostPage>(`/posts/${id}/replies`, { params: { cursor: cursor ?? undefined, size } }),
  /** 답글 작성. 응답은 새로 만들어진 게시글(parentId = id) */
  reply: (id: number, content: string) => http.post<Post>(`/posts/${id}/replies`, { content })
}

/**
 * 이미지 업로드 (제안 계약, API_SPEC §6.9). multipart 의 file 필드 하나 → { url }.
 * 받은 url 을 게시글 imageUrl 로 그대로 쓴다.
 */
export const imageApi = {
  upload: (file: File, onProgress?: (percent: number) => void) => {
    const form = new FormData()
    form.append('file', file)
    return http.post<{ url: string }>('/images', form, {
      timeout: 60000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
      }
    })
  }
}

/** 알림 서비스 (.NET, API_SPEC §13). 실시간 수신(SSE)은 stores/notifications.ts 가 직접 연결한다 */
export const notificationApi = {
  list: (cursor: number | null, size = 20) =>
    http.get<NotificationPage>('/notifications', { params: { cursor: cursor ?? undefined, size } }),
  unreadCount: () => http.get<{ count: number }>('/notifications/unread-count'),
  readAll: () => http.post('/notifications/read-all'),
  read: (id: number) => http.patch(`/notifications/${id}/read`)
}

export const feedApi = {
  list: (cursor: number | null, size = 20) =>
    http.get<FeedResponse>('/feeds', { params: { cursor: cursor ?? undefined, size } })
}

/** X 홈 타임라인 연동 (API_SPEC §14). 자동 재시도·자동 새로고침은 하지 않는다 (§14.5) */
export const xApi = {
  status: () => http.get<XConnection>('/integrations/x'),
  connect: () => http.post<XConnection>('/integrations/x/connect'),
  disconnect: () => http.delete('/integrations/x'),
  timeline: (cursor: string | null, size = 10) =>
    http.get<XTimelinePage>('/integrations/x/timeline', { params: { cursor: cursor ?? undefined, size } })
}

/** 쪽지 (chat-service, API_SPEC §15). 실시간 없음: 화면이 주기적으로 다시 받는다 */
export const chatApi = {
  /** 상대와의 방. 있으면 200, 없으면 만들고 201. 둘 다 같은 모양 */
  openRoom: (targetUserId: number) => http.post<ChatRoom>('/chats/rooms', { targetUserId }),
  /** 내 방 목록 (최근 메시지순). 메시지가 없는 방은 빠진다 */
  rooms: (cursor: number | null, size = 20) =>
    http.get<ChatRoomPage>('/chats/rooms', { params: { cursor: cursor ?? undefined, size } }),
  /** 방의 메시지 (최신순, 커서 = 메시지 id) */
  messages: (roomId: number, cursor: number | null, size = 30) =>
    http.get<ChatMessagePage>(`/chats/rooms/${roomId}/messages`, { params: { cursor: cursor ?? undefined, size } }),
  /** 받는 사람이 나를 팔로우하지 않으면 403 CHAT_NOT_ALLOWED */
  send: (roomId: number, content: string) =>
    http.post<ChatMessage>(`/chats/rooms/${roomId}/messages`, { content }),
  /** 이 방에서 상대가 보낸 메시지를 모두 읽음 */
  markRead: (roomId: number) => http.post(`/chats/rooms/${roomId}/read`),
  update: (messageId: number, content: string) =>
    http.put<ChatMessage>(`/chats/messages/${messageId}`, { content }),
  remove: (messageId: number) => http.delete(`/chats/messages/${messageId}`),
  unreadCount: () => http.get<{ count: number }>('/chats/unread-count')
}
