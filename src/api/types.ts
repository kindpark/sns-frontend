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
  /** 첫 장 (대표 이미지). imageUrls 가 있으면 imageUrls[0] 과 같다 */
  imageUrl: string | null
  /** 이미지 여러 장, 최대 4 (API_SPEC §6.11). 백엔드가 아직 안 채우면 없다 → postImages() 로 읽는다 */
  imageUrls?: string[] | null
  likeCount: number
  commentCount: number
  liked: boolean
  /** 재게시 수 / 내가 재게시했는지 (API_SPEC §6.1, §6.8). 백엔드가 아직 안 채우면 없을 수 있다 */
  repostCount?: number | null
  reposted?: boolean | null
  /** 인용 재게시 (§6.10). quoteId 가 있으면 인용 글. quotedPost 가 null 이면 원글이 삭제된 것,
   *  필드 자체가 없으면(백엔드가 아직 안 채움) 프론트가 quoteId 로 따로 불러온다 */
  quoteId?: number | null
  quoteCount?: number | null
  quotedPost?: Post | null
  /** 피드 전용. 이 카드가 누구의 재게시로 피드에 들어왔는지 (§7.0). 원글 항목이면 null, 피드 밖 응답엔 없다 */
  repostedBy?: number | null
  createdAt: string
}

/** 글에 붙은 이미지들. imageUrls 가 없는 예전 응답은 imageUrl 하나짜리로 본다 (§6.11 호환) */
export function postImages(p: Pick<Post, 'imageUrl' | 'imageUrls'>): string[] {
  if (p.imageUrls && p.imageUrls.length) return p.imageUrls
  return p.imageUrl ? [p.imageUrl] : []
}

/** 커서 페이지. 피드와 답글 목록이 같은 형태를 쓴다. */
export interface PostPage {
  posts: Post[]
  nextCursor: number | null
}

export type FeedResponse = PostPage

/** GET /posts/{id}/likes 응답 (§6.7). 최근에 누른 순, nextCursor 는 post_likes 행 id */
export interface LikeUsersPage {
  userIds: number[]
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
  /** @아이디. 백엔드에 handle 컬럼이 생기기 전에는 오지 않는다 (API_SPEC §8) */
  handle?: string | null
}

/** GET /users/{id}/profile 응답 (API_SPEC §8.3). 카운트·가입일은 백엔드 구현 전에는 null 일 수 있다. */
export interface Profile {
  id: number
  handle: string | null
  nickname: string
  bio: string | null
  profileImageUrl: string | null
  bannerImageUrl: string | null
  createdAt: string | null
  followerCount: number | null
  followingCount: number | null
  /** 프로필 응답에는 없다. 화면이 GET /users/{id}/posts/count 로 따로 받아 채운다 (서비스 경계, §8.3) */
  postCount?: number | null
  /** 내 프로필인지 */
  me: boolean
  /** 내가 이 사람을 팔로우 중인지. 모르면 null */
  followedByMe: boolean | null
}

/** PATCH /users/me 요청. 보낸 필드만 바뀐다. */
export type ProfileUpdate = Partial<
  Pick<Profile, 'nickname' | 'handle' | 'bio' | 'profileImageUrl' | 'bannerImageUrl'>
>

/** 팔로워·팔로잉 목록의 한 줄 */
export interface FollowUser {
  id: number
  handle: string | null
  nickname: string
  bio: string | null
  profileImageUrl: string | null
  /** 내가 이 사람을 팔로우 중인지 (버튼 상태). 내 자신이면 null */
  followedByMe: boolean | null
}

/** GET /users/{id}/followers, GET /users/me/followings 응답. nextCursor 는 follows 행 id */
export interface FollowPage {
  users: FollowUser[]
  nextCursor: number | null
}

/** 프로필 탭 (X): 게시물(원글) · 답글 · 재게시 · 미디어 */
export type ProfileTab = 'posts' | 'replies' | 'reposts' | 'media'

/**
 * 알림 한 개 (API_SPEC §13.2). 목록 API 와 SSE 가 같은 모양.
 * 문구는 서버가 주지 않는다. 프론트가 type 과 actorId 의 현재 닉네임으로 만든다.
 */
export interface AppNotification {
  id: number
  type: 'follow.created' | 'reply.created' | 'like.created' | 'repost.created' | 'quote.created' | 'user.created' | string
  /** 행동한 사람. 가입인사(user.created)처럼 행동한 사람이 없는 알림은 null */
  actorId: number | null
  postId: number | null
  createdAt: string
  read: boolean
}

/** GET /notifications 응답 (최신순, 커서 = 알림 id) */
export interface NotificationPage {
  notifications: AppNotification[]
  nextCursor: number | null
}

/** X 연동 (API_SPEC §14.3) */
export interface XConnection {
  connected: boolean
  username: string | null
  /** official 모드의 connect 응답에만 있다. 있으면 그 주소(X 로그인)로 이동한다 */
  authorizeUrl?: string
}

export interface XAuthor {
  id: string // X 의 id 는 2^53 을 넘을 수 있어 문자열
  username: string
  name: string
  profileImageUrl: string | null
}

export interface XPost {
  id: string
  text: string
  createdAt: string
  author: XAuthor
  url: string | null
}

export interface XTimelinePage {
  items: XPost[]
  nextCursor: string | null
}

/** 쪽지 메시지 (API_SPEC §15.2.3). 삭제된 메시지는 deleted = true, content = null */
export interface ChatMessage {
  id: number
  roomId: number
  senderId: number
  content: string | null
  createdAt: string
  /** 받는 사람이 읽었나 */
  read: boolean
  deleted: boolean
}

/** 1:1 대화방 (§15.2.1, §15.2.2). 방 열기 응답에는 lastMessage, unreadCount 가 없다 */
export interface ChatRoom {
  id: number
  otherUserId: number
  createdAt: string
  lastMessage?: ChatMessage | null
  unreadCount?: number
}

export interface ChatRoomPage {
  rooms: ChatRoom[]
  nextCursor: number | null
}

export interface ChatMessagePage {
  messages: ChatMessage[]
  nextCursor: number | null
}
