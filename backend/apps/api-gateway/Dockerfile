# Multi-stage Dockerfile for api-gateway
# Enforces non-root execution (Rule 7) and environment parity (Rule 3)

FROM node:20-alpine AS builder

WORKDIR /usr/src/app

COPY package*.json ./
COPY packages/ ./packages/
COPY apps/api-gateway/ ./apps/api-gateway/

RUN npm install --omit=dev --workspace=@aegis/api-gateway --workspace=@aegis/contracts --workspace=@aegis/logger

# Production Runtime Image
FROM node:20-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=8080

# Create non-root unprivileged service account
RUN addgroup -g 10001 -S aegis && \
    adduser -u 10001 -S aegis -G aegis

COPY --from=builder --chown=aegis:aegis /usr/src/app /usr/src/app

USER 10001:10001

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:8080/health/live || exit 1

CMD ["node", "apps/api-gateway/src/server.js"]
