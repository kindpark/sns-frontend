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
- `src/stores/notifications.ts` : `fetch-event-source` 기반 SSE 구독(쿠키 인증, 자동 재연결, 401 시 중단)
- `src/views` : 로그인, 회원가입, 타임라인(커서 페이징), 게시글 상세(댓글 목록/작성)
- `src/components` : PostCard, NotificationBell

## 참고

- 팔로우는 아직 "사용자 ID 입력" 방식입니다(검색 API 없음). 내 ID는 상단 닉네임 옆 `#번호`입니다.
- 인증은 서버가 설정하는 httpOnly 쿠키로 처리합니다. 백엔드에 `POST /users/login`(쿠키 설정), `POST /users/logout`(쿠키 삭제), `GET /users/me`(미인증 시 401)가 필요합니다.
- 쿠키로 토큰을 읽을 수 없어도 XSS 로 사용자 대신 요청을 보낼 수는 있으므로, 사용자 입력은 항상 텍스트로만 렌더링합니다(`v-html` 미사용).
