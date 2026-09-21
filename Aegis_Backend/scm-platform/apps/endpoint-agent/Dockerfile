FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts || npm install --omit=dev --ignore-scripts

COPY apps/endpoint-agent ./apps/endpoint-agent

ENV NODE_ENV=production
ENV AEGIS_API_URL=http://api:8080

CMD ["node", "apps/endpoint-agent/index.js", "--daemon"]
