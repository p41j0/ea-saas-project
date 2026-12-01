# =============================================================================
# Image backend (Express API)
#
# PENTING: build context-nya ROOT repo, bukan ./backend.
# backend/package.json bergantung pada "@easaas/parser": "file:../packages/parser".
# Dengan context ./backend, direktori parser berada di luar context dan
# `npm ci` gagal dengan "Could not install ... file:../packages/parser".
# Di docker-compose.yml sudah ditulis: build.context: . + build.dockerfile: backend/Dockerfile
# =============================================================================

# ---- Stage 1: pohon dependensi ------------------------------------------------
FROM node:20-alpine AS deps

WORKDIR /app

# Manifest saja dulu supaya layer dependensi ter-cache selama source berubah.
COPY backend/package.json backend/package-lock.json ./backend/
COPY packages/parser/package.json packages/parser/package-lock.json ./packages/parser/

# Parser di-resolve sebagai symlink (file:../packages/parser), jadi direktori dan
# manifest-nya harus sudah ada ketika npm menyusun pohon dependensi.
# Chromium tidak diperlukan di image API: yang menjalankan Puppeteer adalah
# service parser-worker, bukan backend.
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_SKIP_DOWNLOAD=true

# packages/parser ikut di-install supaya tsc miliknya tersedia untuk build di
# stage berikutnya (dependensi runtime parser sudah ter-hoist ke backend/node_modules).
RUN cd packages/parser && npm ci \
 && cd ../backend && npm ci

# ---- Stage 2: kompilasi TypeScript -------------------------------------------
FROM node:20-alpine AS build

WORKDIR /app

COPY --from=deps /app ./
COPY backend/ ./backend/
COPY packages/parser/ ./packages/parser/
# Dibutuhkan `npm run migrate` / `npm run seed` di dalam container.
COPY packages/database/ ./packages/database/

# packages/parser ikut dibangun: backend me-load modul itu lewat symlink
# node_modules/@easaas/parser, dan Node mencari dependensinya (ioredis, cheerio)
# mulai dari direktori parser itu sendiri, bukan dari backend/node_modules.
RUN cd packages/parser && npm run build \
 && cd ../backend && npm run build

# ---- Stage 3: runtime ---------------------------------------------------------
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
# ts-node/typescript tidak ikut ke runtime; pakai node dist + skrip hasil build.
ENV PORT=4000

COPY --from=build /app/backend/package.json ./backend/
COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/packages/parser ./packages/parser
COPY --from=build /app/packages/database ./packages/database

EXPOSE 4000

CMD ["node", "backend/dist/index.js"]
