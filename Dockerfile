FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
COPY tsconfig.json tsconfig.build.json vite.config.ts ./
COPY openapi ./openapi
COPY config ./config
COPY src ./src

RUN npm ci \
  && npm run build \
  && npm prune --omit=dev

FROM node:20-alpine AS runtime

RUN apk add --no-cache dumb-init

WORKDIR /app

ENV NODE_ENV=production

COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/config ./config
COPY --from=build /app/openapi ./openapi

RUN mkdir -p /app/data /app/logs \
  && chown -R node:node /app

USER node

EXPOSE 3000 9090

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${AETHEROS_ADMIN_PORT:-9090}/health" >/dev/null || exit 1

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/cli/index.js", "--no-open"]
