# Multi-stage Dockerfile for asset-service
# Enforces non-root execution (Rule 7) and environment parity (Rule 3)

FROM node:20-alpine AS builder

WORKDIR /usr/src/app

COPY package*.json ./
COPY packages/ ./packages/
COPY apps/asset-service/ ./apps/asset-service/

RUN npm install --omit=dev --workspace=@aegis/asset-service --workspace=@aegis/contracts --workspace=@aegis/logger

# Production Runtime Image
FROM node:20-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=3001

# Create non-root unprivileged service account
RUN addgroup -g 10001 -S aegis && \
    adduser -u 10001 -S aegis -G aegis

COPY --from=builder --chown=aegis:aegis /usr/src/app /usr/src/app

USER 10001:10001

EXPOSE 3001

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health/live || exit 1

CMD ["node", "apps/asset-service/src/server.js"]
