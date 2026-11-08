export interface ApiErrorBody {
  code: string
  message: string
  status: number
}

export interface Post {
  id: number
  userId: number
  content: string
  imageUrl: string | null
  likeCount: number
  commentCount: number
  liked: boolean
  createdAt: string
}

export interface FeedResponse {
  posts: Post[]
  nextCursor: number | null
}

export interface CommentItem {
  id: number
  postId: number
  userId: number
  content: string
  createdAt: string
}

export interface CommentPage {
  comments: CommentItem[]
  nextCursor: number | null
}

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
  type: 'follow.created' | 'comment.created' | 'like.created' | string
  message: string
  actorId: number
  actorNickname: string | null
  postId: number | null
  createdAt: string
  read?: boolean
}
