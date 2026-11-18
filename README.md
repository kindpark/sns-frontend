# Frontend (Vue 3 + Vite + TypeScript + Pinia + Vue Router 4)

## 개발 서버

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

`/api` 요청은 Vite 가 Nginx 게이트웨이(기본 `http://localhost`)로 프록시합니다(CORS 불필요).
게이트웨이 포트를 바꿨다면 `VITE_PROXY_TARGET=http://localhost:8088 npm run dev`.
백엔드는 루트에서 `docker compose up -d --build` 로 먼저 띄워 두세요.

## Docker (게이트웨이가 `/` 로 프론트를 서빙)

루트 `docker compose up -d --build` 후 http://localhost 접속.

## 구조

- `src/api` : axios 인스턴스(401 시 로그인 상태 초기화), 도메인 API, 타입
- `src/stores/auth.ts` : 로그인/가입/로그아웃, `GET /users/me` 로 로그인 상태 복원
- `src/stores/users.ts` : 사용자 ID → 닉네임 캐시 (`GET /users?ids=` 일괄 조회)
- `src/stores/notifications.ts` : 알림 (API_SPEC §13). 접속·재접속 때 `GET /notifications` 와 `unread-count` 로 지난 알림을 채우고,
  `fetch-event-source` 기반 SSE(쿠키 인증, 자동 재연결, 401 시 중단)로 새 알림을 받는다. 문구는 `type` + 보낸 사람의 현재 닉네임으로 프론트가 만든다.
  알림 창을 열면 `POST /notifications/read-all` 로 모두 읽음 처리한다.
- `src/views` : 로그인, 회원가입, 타임라인(커서 페이징), 게시글 스레드(부모 글 → 현재 글 → 답글 목록/작성), 프로필(`/users/:id`)
- `src/components` : PostCard(X 스타일: 카드 클릭 → 스레드, 본인 글 ⋯ 메뉴로 삭제), UserAvatar, ProfileEditDialog, NotificationBell

## 백엔드 포트

Spring 이 8081 처럼 게이트웨이(80)가 아닌 포트에서 돌면 `frontend/.env.development.local` 에
`VITE_PROXY_TARGET=http://localhost:8081` 을 두고 개발 서버를 다시 켭니다(이 파일은 git 에 올라가지 않음).
알림 서비스(.NET)도 직접 띄웠다면 같은 파일에 `VITE_NOTIFICATION_TARGET=http://localhost:8084` 를 추가합니다.
`/api/v1/notifications` 만 그쪽으로 가고 나머지 `/api` 는 Spring 으로 갑니다 (게이트웨이의 nginx 규칙과 같음).

## 프로필 (API_SPEC §8)

- `GET /users/{id}/profile`, `GET /users/{id}/posts?tab=posts|replies|reposts|media`, `PATCH /users/me` 를 사용합니다.
- 백엔드에 아직 없으면(404 `NOT_FOUND`) 화면이 안내를 띄우고 있는 API 로 대신합니다:
  헤더는 `GET /users?ids=`, 내 프로필 탭은 `GET /posts/me`, 다른 사람 프로필 탭은 `GET /posts/all` 에서 그 사람 글만 골라 보여줌. 프로필 수정은 대신할 API 가 없어 저장되지 않습니다.
- 글쓰기 창에 이미지를 끌어다 놓거나(Ctrl+V 붙여넣기, 🖼 버튼도 가능) 넣을 수 있습니다.
  다른 웹페이지의 이미지는 그 주소를 그대로 쓰고, 내 컴퓨터의 파일은 `POST /images`(API_SPEC §6.9)로 올린 뒤 받은 주소를 씁니다.
  이 업로드 API 가 아직 없으면 파일은 넣을 수 없다고 안내합니다.
- 프로필의 "팔로워"를 누르면 `/users/:id/followers`, 내 프로필의 "팔로잉"을 누르면 `/users/:id/followings` 목록이 열립니다.
  `GET /users/{id}/followers`(공개), `GET /users/me/followings`(본인만) → `{ users: [{id, handle, nickname, bio, profileImageUrl, followedByMe}], nextCursor }`.
  남의 팔로잉 주소로 들어오면 "본인만 볼 수 있다"는 안내만 보여 주고, API 가 없으면(404) 그 사실을 안내합니다.
- 글을 쓰면 서버 피드 캐시와 상관없이 방금 쓴 글을 타임라인 맨 위에 붙입니다. 삭제한 글은 화면에서 바로 뺍니다.

## 참고

- 팔로우는 아직 "사용자 ID 입력" 방식입니다(검색 API 없음). 내 ID는 상단 닉네임 옆 `#번호`입니다.
- 인증은 서버가 설정하는 httpOnly 쿠키로 처리합니다. 백엔드에 `POST /users/login`(쿠키 설정), `POST /users/logout`(쿠키 삭제), `GET /users/me`(미인증 시 401)가 필요합니다.
- 답글은 X 처럼 **게시글 자체**입니다. 게시글 응답에 `parentId`(원글이면 `null`)가 필요하고, `commentCount` 는 직접 달린 답글 수입니다.
  - `POST /posts/{id}/replies` 본문 `{content}` → 새 게시글(`parentId = id`)
  - `GET /posts/{id}/replies?cursor=&size=` → `{posts, nextCursor}` (오래된 순, `id > cursor`)
  - 상세 화면은 `parentId` 를 따라 `GET /posts/{id}` 를 최대 10번 올라가며 부모 글을 보여주고, 불러오지 못한 부모(삭제 등)는 "삭제되었거나 볼 수 없는 게시물"로 표시합니다.
- 쿠키로 토큰을 읽을 수 없어도 XSS 로 사용자 대신 요청을 보낼 수는 있으므로, 사용자 입력은 항상 텍스트로만 렌더링합니다(`v-html` 미사용).
