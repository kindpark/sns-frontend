# SNS Feed 프론트엔드

SNS MSA 프로젝트의 화면입니다. 글과 피드, 팔로우, 실시간 알림, 쪽지, X 타임라인을 한 화면에서 씁니다.

Vue 3 · TypeScript · Vite · Pinia · Vue Router · Axios

## 함께 쓰는 저장소

| 저장소 | 맡은 일 | 직접 실행할 때 포트 |
|---|---|---|
| [msa_login](https://github.com/kindpark/msa_login) | 회원, 로그인, 팔로우, 프로필, X 연동 | 8081 |
| [msa_post_feed](https://github.com/kindpark/msa_post_feed) | 글, 답글, 좋아요, 재게시, 피드, 이미지 | 8082 |
| [msa-chat](https://github.com/kindpark/msa-chat) | 쪽지 | 8083 |
| [alarm](https://github.com/kindpark/alarm) | 알림 저장, SSE 전송 | 8084 |
| sns-infra (비공개) | Docker Compose, nginx 게이트웨이 | 80 |

API 계약은 msa_post_feed 저장소의 `docs/API_SPEC.md` 에 있습니다. 코드 주석의 `§` 번호가 그 문서의 절 번호입니다.

## 실행

### 전체를 Docker 로

`sns-infra` 폴더에서 실행한 뒤 http://localhost 로 접속합니다.

```bash
docker compose up -d --build
```

이 저장소의 `Dockerfile` 이 정적 파일을 빌드하고 nginx 로 제공합니다. API 경로를 서비스별로 나누는 일은 `sns-infra` 의 게이트웨이가 합니다.

### 화면만 개발 서버로

```bash
npm install
npm run dev
```

http://localhost:5173 으로 접속합니다. `/api` 요청은 Vite 가 게이트웨이(`http://localhost`)로 넘기므로 백엔드를 먼저 켜 두어야 합니다.

백엔드를 게이트웨이 없이 직접 켰다면 `.env.development.local` 을 만들고 개발 서버를 다시 켭니다. 이 파일은 git 에 올라가지 않습니다.

```properties
VITE_PROXY_TARGET=http://localhost:8081
VITE_POST_TARGET=http://localhost:8082
VITE_CHAT_TARGET=http://localhost:8083
VITE_NOTIFICATION_TARGET=http://localhost:8084
```

`VITE_PROXY_TARGET` 은 나머지 경로가 모두 가는 기본 주소입니다. 적지 않은 항목도 이 주소를 씁니다.

### 빌드

```bash
npm run build     # 타입 검사 후 dist/ 에 빌드
npm run preview   # 빌드 결과 확인
```

자동화된 테스트는 아직 없습니다.

## 화면

| 주소 | 화면 |
|---|---|
| `/` | 홈 피드, 글쓰기, @아이디로 팔로우 |
| `/?tab=x` | X 홈 타임라인. 우리 피드와 섞지 않음 |
| `/posts/:id` | 부모 글 → 현재 글 → 답글 |
| `/users/:id` | 프로필. 게시물·답글·재게시·미디어 탭 |
| `/users/:id/followers`, `/followings` | 팔로워, 팔로잉. 팔로잉은 본인만 볼 수 있음 |
| `/messages`, `/messages/:roomId` | 쪽지 목록, 대화방 |
| `/login`, `/signup`, `/find-id` | 로그인, 회원가입, 가입 이메일 찾기 |

- 글은 1,000자, 이미지는 4장까지 넣을 수 있습니다. 끌어다 놓기, 붙여넣기, 파일 선택, 주소 입력을 지원합니다. 파일은 장당 5MB 까지입니다.
- 휴대폰에서는 홈 화면에 추가해 앱처럼 열 수 있습니다.

## 구조

```text
src/
├─ api/          axios 설정(http.ts), API 함수(index.ts), 타입(types.ts)
├─ stores/       로그인, 알림, 쪽지, 사용자 정보, 이미지 보기 상태 (Pinia)
├─ views/        주소마다 하나씩 있는 화면
├─ components/   글 카드, 글쓰기 창, 인용 창, 알림 벨 등
├─ utils/        이미지 입력, 당겨서 새로고침, 날짜 표시 등
├─ router/       주소와 로그인 확인
└─ config/       기능 켜기/끄기
```

## 동작 방식

### 로그인

- 토큰은 HttpOnly 쿠키에 있어 JavaScript 로 읽을 수 없습니다. 새로고침하면 `GET /users/me` 로 로그인 상태를 되살립니다.
- 요청이 401 을 받으면 refresh 를 한 번 보내고 원래 요청을 다시 보냅니다. 여러 요청이 동시에 401 을 받아도 진행 중인 refresh 하나를 같이 기다립니다. refresh 토큰은 한 번만 쓸 수 있기 때문입니다. 이 처리는 탭마다 따로이고, 탭끼리 겹치는 경우는 서버가 처리합니다.
- refresh 가 401 이면 로그아웃하고, 503 이나 연결 실패면 로그인 상태를 유지합니다. 서버의 Redis 장애 한 번에 모두 로그아웃되지 않게 하려는 것입니다.

### 알림과 쪽지

- 알림은 SSE 로 받습니다. 끊기면 3초 뒤 다시 연결하고, 끊긴 사이의 알림은 목록 API 로 채웁니다.
- 서버의 ping 이 45초 동안 오지 않으면 연결이 끊긴 것으로 보고 다시 연결합니다.
- 쪽지는 HTTP 로 보내고, 새 쪽지 신호는 알림과 같은 SSE 연결로 받습니다. 신호를 놓칠 때를 대비해 대화방은 5초, 목록은 15초, 안 읽은 수는 30초마다 다시 조회합니다.
- 쪽지는 받는 사람이 나를 팔로우할 때만 보낼 수 있습니다. 판단은 서버가 합니다.

### X 타임라인

X API 는 호출할 때마다 비용이 들 수 있어 자동으로 새로고침하거나 재시도하지 않습니다. 실패하면 "다시 시도"를 눌러야 합니다.

### 보안

- 사용자가 쓴 내용은 텍스트로만 보여 줍니다. `v-html` 은 쓰지 않습니다.
- 프론트의 입력 검사는 편의를 위한 것이고, 실제 검증은 서버가 합니다.

## 아직 안 되는 것

- **비밀번호 재설정:** 메일 인증이 없어 `src/config/features.ts` 에서 꺼 두었습니다. 다시 켜려면 서버의 `feature.password-reset.enabled` 도 켜야 하지만, 메일 인증을 넣기 전에는 켜지 마세요.
- **사용자 검색:** @아이디를 정확히 입력해야 찾을 수 있습니다.
- **팔로우 반영:** 팔로우한 사람의 글이 피드에 나타나기까지 최대 1분이 걸릴 수 있습니다.
