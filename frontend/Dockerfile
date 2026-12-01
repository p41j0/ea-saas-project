# =============================================================================
# Image frontend (Next.js 14 App Router)
#
# Build context: ./frontend (lihat docker-compose.yml).
# File yang tidak boleh masuk context (node_modules host, .next hasil build
# lokal) sudah dikecualikan lewat frontend/.dockerignore.
# =============================================================================

FROM node:20-alpine AS builder

WORKDIR /app

# npm ci: reproduksi persis package-lock.json (npm install bisa menaikkan versi).
COPY package.json package-lock.json ./
RUN npm ci

# Variabel NEXT_PUBLIC_* di-inline oleh Next.js SAAT BUILD, bukan saat runtime.
# Mengisinya lewat environment: di docker-compose saja tidak cukup — harus
# diteruskan sebagai build arg (sudah dilakukan di compose).
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL

COPY . .
RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000

CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
