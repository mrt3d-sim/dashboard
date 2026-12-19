FROM node:26.13.1-alpine3.23 AS build
RUN npm install -g pnpm@11.9.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ARG VITE_API_BASE_URL
ARG VITE_WS_URL
ARG VITE_MOCK_MODE
ARG VITE_VIEWER_URL
ARG VITE_WEB_URL
ARG VITE_AUTH_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_WS_URL=$VITE_WS_URL \
    VITE_MOCK_MODE=$VITE_MOCK_MODE \
    VITE_VIEWER_URL=$VITE_VIEWER_URL \
    VITE_WEB_URL=$VITE_WEB_URL \
    VITE_AUTH_URL=$VITE_AUTH_URL
RUN pnpm build

FROM alpine:3.23.3
RUN apk add --no-cache busybox-extras && adduser -D -H -u 10001 web
COPY --from=build /app/dist /www
COPY httpd.conf /etc/httpd.conf
USER web
EXPOSE 5173
CMD ["busybox-extras","httpd","-f","-p","5173","-h","/www","-c","/etc/httpd.conf"]
