FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci

COPY frontend frontend

ARG VITE_API_BASE=/api
ENV VITE_API_BASE=$VITE_API_BASE

RUN npm run build --workspace frontend

FROM nginx:1.27-alpine

# envsubst is part of gettext — used to inject BACKEND_URL at container startup
RUN apk add --no-cache gettext

# nginx official image automatically processes files in /etc/nginx/templates/
# running envsubst and writing output to /etc/nginx/conf.d/
COPY frontend/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/frontend/dist /usr/share/nginx/html

# Default: points at the docker-compose backend service.
# Override with BACKEND_URL env var in Azure Container Apps.
ENV BACKEND_URL=http://backend:4000

EXPOSE 80
