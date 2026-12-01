# =============================================================================
# Image parser-worker (antrian parsing laporan HTML Strategy Tester)
# Build context: ./packages/parser
# =============================================================================

FROM node:20-alpine

WORKDIR /app

# Puppeteer dipakai hanya sebagai fallback; Chromium diambil dari paket Alpine
# supaya tidak ikut ter-download ke image.
RUN apk add --no-cache chromium nss ca-certificates

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# npm ci: mengikuti package-lock.json persis.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# Worker ini tidak mendengarkan port; ia mengambil job dari Redis.
CMD ["node", "dist/index.js", "--worker"]