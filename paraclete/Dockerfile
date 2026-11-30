# Paraclete (the Twitch bot), built from paraclete/ as the context:
#   docker build --pull -t renaiparagonic/renai-repo:paraclete-<tag> paraclete
# .dockerignore keeps out .env, the dev database, media and build output.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Production dependencies only, without the compiler and test tools.
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# The database lives in /data and the alert media in /media, both mounted
# from the host. The overlay listens on every interface inside the
# container; compose publishes it on the host's loopback only.
RUN mkdir -p /data /media && chown node:node /data
ENV DB_PATH=/data/paraclete.db \
    MEDIA_DIR=/media \
    OVERLAY_HOST=0.0.0.0
# Non-root. compose may run it as another user to share /data with Starfold.
USER node
EXPOSE 8787
# node as PID 1: index.ts handles SIGTERM itself, so `docker stop` is clean.
CMD ["node", "dist/index.js"]
