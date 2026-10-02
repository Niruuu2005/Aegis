# Multi-stage Dockerfile for remediation-service
# Enforces non-root execution (Rule 7) and environment parity (Rule 3)

FROM node:20-alpine AS builder

WORKDIR /usr/src/app

COPY package*.json ./
COPY packages/ ./packages/
COPY apps/remediation-service/ ./apps/remediation-service/

RUN npm install --omit=dev --workspace=@aegis/remediation-service --workspace=@aegis/contracts --workspace=@aegis/logger --workspace=@aegis/messaging --workspace=@aegis/vault-client

# Production Runtime Image
FROM node:20-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=3008

# Create non-root unprivileged service account
RUN addgroup -g 10001 -S aegis && \
    adduser -u 10001 -S aegis -G aegis

COPY --from=builder --chown=aegis:aegis /usr/src/app /usr/src/app

USER 10001:10001

EXPOSE 3008

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3008/health/live || exit 1

CMD ["node", "apps/remediation-service/src/server.js"]
