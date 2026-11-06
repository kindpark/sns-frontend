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

- `src/api` : axios 인스턴스(JWT 첨부 인터셉터, 401 시 로그아웃), 도메인 API, 타입
- `src/stores/auth.ts` : 로그인/가입/로그아웃, JWT 디코딩(`sub`, `nickname`, `exp`), 만료 토큰 자동 폐기
- `src/stores/users.ts` : 사용자 ID → 닉네임 캐시 (`GET /users?ids=` 일괄 조회)
- `src/stores/notifications.ts` : `fetch-event-source` 기반 SSE 구독(Authorization 헤더, 자동 재연결, 401 시 중단)
- `src/views` : 로그인, 회원가입, 타임라인(커서 페이징), 게시글 상세(댓글 목록/작성)
- `src/components` : PostCard, NotificationBell

## 참고

- 팔로우는 아직 "사용자 ID 입력" 방식입니다(검색 API 없음). 내 ID는 상단 닉네임 옆 `#번호`입니다.
- JWT 는 `localStorage` 에 저장합니다. XSS 에 취약하므로 사용자 입력은 항상 텍스트로만 렌더링합니다(`v-html` 미사용).
