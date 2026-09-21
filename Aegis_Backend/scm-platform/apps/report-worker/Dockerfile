FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts || npm install --omit=dev --ignore-scripts

COPY apps/report-worker ./apps/report-worker
COPY apps/api-server/src/cron.js ./apps/api-server/src/cron.js
COPY apps/api-server/src/worker-heartbeat.js ./apps/api-server/src/worker-heartbeat.js

RUN mkdir -p /data/reports

ENV NODE_ENV=production
ENV REPORT_STORE_PATH=/data/reports

CMD ["node", "apps/report-worker/index.js"]
