# 1단계: 정적 파일 빌드
FROM node:22-alpine AS build
WORKDIR /app
# 의존성 파일만 먼저 복사: 코드만 바뀌면 npm ci 를 다시 하지 않는다 (레이어 캐시)
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# 2단계: nginx 로 정적 파일만 제공. API 경로 나누기는 게이트웨이(sns-infra/nginx)가 한다
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
