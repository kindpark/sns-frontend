export interface ApiErrorBody {
  code: string
  message: string
  status: number
}

/**
 * 게시글. X 처럼 답글도 게시글이다: parentId 가 null 이면 원글, 값이 있으면 그 글에 단 답글.
 * commentCount 는 이 글에 직접 달린 답글 수다.
 */
export interface Post {
  id: number
  userId: number
  parentId: number | null
  content: string
  imageUrl: string | null
  likeCount: number
  commentCount: number
  liked: boolean
  createdAt: string
}

/** 커서 페이지. 피드와 답글 목록이 같은 형태를 쓴다. */
export interface PostPage {
  posts: Post[]
  nextCursor: number | null
}

export type FeedResponse = PostPage

/** GET /users/me 응답 (로그인한 본인 정보) */
export interface CurrentUser {
  id: number
  email: string
  nickname: string
}

/** POST /users/find-id 응답. 예: { emails: ["abc***@gmail.com"] } */
export interface FindIdResponse {
  emails: string[]
}

export interface PublicUser {
  id: number
  nickname: string
  profileImageUrl: string | null
  bio: string | null
}

export interface AppNotification {
  id: string
  type: 'follow.created' | 'reply.created' | 'like.created' | string
  message: string
  actorId: number
  actorNickname: string | null
  postId: number | null
  createdAt: string
  read?: boolean
}
