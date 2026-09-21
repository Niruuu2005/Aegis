FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts || npm install --omit=dev --ignore-scripts

COPY apps/integration-worker ./apps/integration-worker
COPY apps/api-server/src/worker-heartbeat.js ./apps/api-server/src/worker-heartbeat.js
COPY packages ./packages

ENV NODE_ENV=production

CMD ["node", "apps/integration-worker/index.js"]
