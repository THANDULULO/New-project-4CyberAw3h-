FROM node:22-alpine

WORKDIR /app

RUN apk add --no-cache openssl

ARG DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder
ENV DATABASE_URL=$DATABASE_URL

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json

RUN npm ci

COPY backend backend

WORKDIR /app/backend

RUN sed -i 's/\r$//' docker-entrypoint.sh && npm run db:generate && npm run build

EXPOSE 4000

CMD ["sh", "./docker-entrypoint.sh"]
