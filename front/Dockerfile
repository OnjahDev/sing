# syntax=docker/dockerfile:1.7

# === Builder ===
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY back/package.json ./back/
COPY front/package.json ./front/
COPY graphql/package.json ./graphql/

# Sources requises avant install (codegen puis build front)
COPY graphql/ ./graphql/

RUN npm ci

COPY front/ ./front/

RUN npm run codegen && npm run build -w front

# === Runtime ===
FROM nginx:alpine AS runtime
COPY front/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/front/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
