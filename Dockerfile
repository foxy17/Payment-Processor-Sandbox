FROM node:18-alpine AS builder
WORKDIR /app

# Install OpenSSL for Prisma
RUN apk add --no-cache openssl libssl3

COPY package*.json tsconfig.json ./
RUN npm ci

COPY src ./src
COPY prisma ./prisma
RUN npm run build   # expects "build": "tsc -p tsconfig.json" in package.json

FROM node:18-alpine
WORKDIR /app

# Install OpenSSL for Prisma
RUN apk add --no-cache openssl libssl3

COPY --from=builder /app/dist ./dist
# Static dashboard assets are not emitted by tsc
COPY --from=builder /app/src/dashboard/public ./dist/dashboard/public
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev        # production-only deps
RUN npx prisma generate

CMD ["node", "dist/server.js"]

USER node
