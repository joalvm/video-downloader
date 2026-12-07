# syntax=docker/dockerfile:1

ARG NODE_VERSION=26

# ---------------------------------------------------------------------------
# Build: compile TypeScript (TS 7 native compiler) to ./build
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---------------------------------------------------------------------------
# Production dependencies only
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund

# ---------------------------------------------------------------------------
# Runtime
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS runtime

# ffmpeg: merge audio/video, convert to mp3, embed metadata/thumbnails.
# python3: yt-dlp runtime. Node.js (already in the image) solves YouTube JS challenges.
RUN apk add --no-cache ffmpeg python3 ca-certificates

ENV VIRTUAL_ENV=/opt/venv \
    PATH="/opt/venv/bin:$PATH" \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1

# yt-dlp[default]: yt-dlp-ejs (YouTube challenge solver), certifi, brotli, websockets, ...
# yt-dlp[curl-cffi]: browser impersonation (--impersonate).
# The venv belongs to "node" so the container can update yt-dlp on start (YTDLP_AUTO_UPDATE).
RUN python3 -m venv "$VIRTUAL_ENV" \
    && pip install --upgrade "yt-dlp[default,curl-cffi]" \
    && chown -R node:node "$VIRTUAL_ENV" \
    && yt-dlp --version

WORKDIR /app

ENV NODE_ENV=production \
    APP_PORT=3000

COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY package.json ./
COPY views ./views
COPY public ./public
COPY --chmod=755 .docker/entrypoint.sh /usr/local/bin/app-entrypoint

# Library folder (bind mounted by compose); owned by node for named volumes too.
RUN mkdir -p /data/library && chown node:node /data/library

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.APP_PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["app-entrypoint"]
CMD ["node", "build/server.js"]
