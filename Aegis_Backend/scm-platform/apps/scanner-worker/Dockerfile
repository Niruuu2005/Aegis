FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts || npm install --omit=dev --ignore-scripts

COPY apps/scanner-worker ./apps/scanner-worker
COPY apps/api-server/src/crypto.js ./apps/api-server/src/crypto.js
COPY apps/api-server/src/cron.js ./apps/api-server/src/cron.js
COPY apps/api-server/src/dynamic-query.js ./apps/api-server/src/dynamic-query.js
COPY apps/api-server/src/worker-heartbeat.js ./apps/api-server/src/worker-heartbeat.js
COPY packages ./packages

ENV NODE_ENV=production

CMD ["node", "apps/scanner-worker/index.js"]
