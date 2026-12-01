# EA SaaS Platform

Platform SaaS profesional untuk Marketplace Expert Advisor (EA) Trading MetaTrader 4/5.

## Fitur Utama

### Public Website
- Katalog EA dengan filter kategori
- Ranking global EA dengan skor 0-100
- Detail analitik EA (equity curve, monthly heatmap, drawdown map)
- Halaman broker referral

### User Panel
- Dashboard pembeli
- Pengelolaan langganan (lifetime, bulanan, tahunan)
- Penerbitan lisensi EA
- Rekomendasi broker

### Admin Panel
- Upload EA dan file backtest HTML
- Manajemen lisensi (terbitkan, cabut, batasi akun)
- Pengaturan harga EA
- Manajemen konten broker
- Manajemen pengguna dan audit log

## Arsitektur

- **Frontend**: Next.js App Router, Tailwind CSS, Recharts
- **Backend**: Node.js Express + TypeScript
- **Database**: PostgreSQL
- **Cache & Queue**: Redis
- **Container**: Docker & Docker Compose

## Struktur Direktori

```
EA_SaaS_Project/
├── backend/                    # Express + TypeScript API
├── frontend/                   # Next.js App Router
├── packages/
│   ├── database/               # SQL migration & seed
│   └── parser/                 # MT4/MT5 HTML parser (Cheerio + Puppeteer)
├── docs/
│   └── openapi/                # OpenAPI spec (License API)
├── mql5/                       # Snippet validator EA (MQL5)
├── nginx/                      # Nginx config
├── docker-compose.yml
└── .env.example
```

## Instalasi Cepat (Docker)

```bash
# Clone atau salin file ke direktori proyek
cd D:\Development\EA_SaaS_Project

# Salin environment variable
cp .env.example .env
# Edit .env sesuai kebutuhan

# Jalankan semua layanan
docker compose up -d --build

# Jalankan migrasi database
docker compose exec backend npm run migrate

# Jalankan seed data
docker compose exec backend npm run seed
```

## Akses Aplikasi

- Frontend: http://localhost:3000
- Backend API: http://localhost:4000
- Health check: http://localhost:4000/health

## Credentials Default (Seed Data)

| Role | Email | Password |
|------|-------|----------|
| Super Admin | admin@easaas.local | admin123 |
| User | buyer@easaas.local | buyer123 |

## Menjalankan Parser (Standalone)

```bash
cd packages/parser
npm install
npm run build

# Jalankan worker antrian parsing
npm run start:worker

# Jalankan unit test
npm test
```

## Endpoint Lisensi (OpenAPI)

Dokumentasi lengkap tersedia di:
- `docs/openapi/license.yaml`

Endpoint utama:
```
POST /api/license/validate
Body: { license_key, account_number, ea_id?, version? }
Response: { success, license_key, account_number, max_accounts, bound_accounts, expires_at, is_lifetime, message }
```

## Snippet MQL5

File `mql5/EALicenseValidator.mqh` berisi validator lisensi yang dipanggil sebelum `OnTick` melalui `WebRequest`. Termasuk handling timeout, retry, dan pembatasan trading jika validasi gagal.

## Acceptance Test Checklist

| No | Alur | Kriteria |
|----|------|----------|
| 1 | Unggah HTML backtest MT4/MT5 | Parser mengekstrak header, statistik, deals |
| 2 | File HTML tidak valid | Error jelas, status `failed` |
| 3 | Analitik visual | Equity curve, heatmap Jan-Des, drawdown map |
| 4 | Skor & grade | EA Score 0-100 (PF 30%, RF 40%, stabilitas 30%), grade A-D |
| 5 | Auto-tagging | Scalping, day, swing, martingale, grid, trend, reversal |
| 6 | Admin koreksi tagging | Admin dapat mengubah tag/skor + audit log |
| 7 | POST /license/validate | Success/failed + expires_at + jumlah akun |
| 8 | Account binding | Melebihi max_accounts → 403 |
| 9 | Revokasi lisensi | Dicabut → validasi gagal |
| 10 | Rate limiting | Terlalu banyak request → 429 |
| 11 | Pembelian | Lifetime & langganan, invoice terbit |
| 12 | Webhook pembayaran | Status paid → langganan aktif + lisensi terbit |
| 13 | Broker referral | Daftar, rating admin, pelacakan klik |
| 14 | Notifikasi | Telegram/Email/WhatsApp via antrian |
| 15 | RBAC & JWT | Route admin tidak bisa diakses user biasa |
| 16 | HTTPS & Env | Rahasia dari env, tidak ada hardcode |
| 17 | Responsif & SEO | Halaman publik responsif, metadata Open Graph |

## Deployment Ubuntu VPS (Manual)

1. Install Node.js 20, PostgreSQL 15, Redis, Nginx, Certbot
2. Buat database: `CREATE DATABASE easaas;`
3. Jalankan migrasi: `psql -U easaas -d easaas -f packages/database/migrations/001_initial_schema.sql`
4. Jalankan seed: `psql -U easaas -d easaas -f packages/database/seeds/seed.sql`
5. Backend: `cd backend && npm install && npm run build && npm start` (gunakan pm2)
6. Frontend: `cd frontend && npm install && npm run build && npm start`
7. Parser worker: `cd packages/parser && npm install && npm run build && npm run start:worker`
8. Nginx reverse proxy + Certbot SSL

## Lisensi

MIT License