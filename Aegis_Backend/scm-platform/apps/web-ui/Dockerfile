FROM node:20-alpine AS build

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci || npm install

COPY apps/web-ui ./apps/web-ui
RUN cd apps/web-ui && npm ci || npm install
RUN cd apps/web-ui && npm run build

FROM nginx:alpine
COPY apps/web-ui/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web-ui/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
