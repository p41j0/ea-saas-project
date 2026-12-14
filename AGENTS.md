# AGENTS.md — EA SaaS Project

Petunjuk kerja untuk agen AI (dan manusia) yang mengubah repo ini.
Baca bagian **"Aturan build yang tidak boleh dilanggar"** sebelum menyentuh
Dockerfile, compose, atau `package.json` mana pun.

---

## 1. Apa proyek ini

Platform SaaS untuk menjual/distribusi EA (Expert Advisor) MetaTrader:

- API **Express + TypeScript + PostgreSQL + Redis** (`backend`)
- Web **Next.js 14 App Router** (`frontend`)
- Worker antrian parsing laporan HTML Strategy Tester **Cheerio + Puppeteer** (`packages/parser`)
- Skema SQL + runner migrasi (`packages/database` + `backend/src/scripts`)

Bahasa komentar di repo ini **Bahasa Indonesia**. Tulis komentar baru dengan
bahasa yang sama agar konsisten.

---

## 2. Layout

```
EA_SaaS_Project/
├── backend/                  Express API. entry: src/index.ts -> dist/index.js
│   ├── src/controllers/      logika handler
│   ├── src/routes/           peta URL (semua di bawah /api/...)
│   ├── src/middleware/       auth.ts (JWT), error.ts
│   ├── src/utils/audit.ts    logAudit — SATU bentuk kontrak, lihat §7
│   ├── src/scripts/          migrate.ts, seed.ts, sql-runner.ts (basis `pg`)
│   └── Dockerfile            build context = ROOT repo, bukan ./backend
├── frontend/                 Next.js App Router. app/, lib/, middleware.ts
│   ├── app/admin/page.tsx    dashboard admin di /admin (BUKAN app/(admin)/)
│   ├── public/robots.txt     harus ada; Dockerfile menyalin /app/public
│   └── Dockerfile            build context = ./frontend
├── packages/
│   ├── parser/               @easaas/parser. src/, tests/, __fixtures__/, Dockerfile
│   └── database/
│       ├── migrations/001_initial_schema.sql
│       └── seeds/seed.sql
├── nginx/nginx.conf          reverse proxy (d-mount ke conf.d/default.conf)
├── docker-compose.yml        postgres, redis, backend, parser-worker, frontend, nginx
├── .env.example              salin menjadi .env
└── docs/ , mql5/             dokumentasi & sumber MQL (tidak ikut image)
```

---

## 3. Menjalankan lokal

```bash
# 1. Secret
cp .env.example .env          # lalu ISI nilainya; jangan pakai nilai contoh

# 2. Dependensi (masing-masing paket punya lockfile sendiri)
cd backend         && npm ci
cd ../frontend     && npm ci
cd ../packages/parser && npm ci

# 3. Database harus sudah hidup (Postgres di mana saja) lalu:
cd backend && npm run db:setup      # = migrate + seed
#   atau terpisah:
cd backend && npm run migrate
cd backend && npm run seed

# 4. Development
cd backend && npm run dev           # http://localhost:4000  (health: /health)
cd frontend && npm run dev          # http://localhost:3000
cd packages/parser && npm run start:worker   # consumer antrian parsing
```

`npm run migrate` / `seed` memakai **ts-node**. Setelah `npm run build`, ada
varian biner untuk container: `npm run migrate:node` dan `npm run seed:node`
(menjalankan `dist/scripts/*.js`, tanpa ts-node di image runtime).

Runner migrasi berbasis paket `pg` (bukan `psql`), jadi ia jalan di mesin yang
tidak punya PostgreSQL client ter-install — termasuk di dalam container backend.
Ia mencatat file yang sudah dijalankan di tabel `schema_migrations`, sehingga
aman dijalankan dua kali.

### Parser worker

```bash
cd packages/parser && npm test           # jest, fixtures di __fixtures__/
cd packages/parser && npm run build && npm run start:worker
```

Redis untuk antrian: `REDIS_URL` (default `redis://localhost:6379`). Koneksi
dibuat **lazy** (saat pertama dipakai) — proses API yang hanya meng-import
`produceParseJob` tidak membuka socket Redis.

---

## 4. Menjalankan dengan Docker

```bash
cp .env.example .env                     # isi DB_PASSWORD, REDIS_PASSWORD, JWT_SECRET
docker compose up -d --build

# Skema + data awal (container backend sudah berisi packages/database):
docker compose exec backend npm run migrate:node
docker compose exec backend npm run seed:node
```

Port yang dipublish disengaja diikat ke loopback:
`127.0.0.1:5432`, `127.0.0.1:6379`, `127.0.0.1:4000`, `127.0.0.1:3000`.
Yang terbuka ke jaringan hanya `nginx` (80, dan 443 setelah sertifikat aktif).

Secret wajib memakai `${VAR:?pesan}`: kalau `.env` tidak diisi, compose berhenti
dengan pesan jelas, bukan menjalankan Postgres/Redis tanpa password.

---

## 5. Aturan build yang tidak boleh dilanggar

1. **Image backend memakai context ROOT.**
   `backend/package.json` punya `"@easaas/parser": "file:../packages/parser"`.
   Dengan context `./backend`, direktori parser berada di luar context dan
   `npm ci` gagal. Karena itu compose menuliskan:
   ```yaml
   backend:
     build: { context: ., dockerfile: backend/Dockerfile }
   ```
   Jangan "merapikan" ini menjadi `context: ./backend`.

2. **`packages/parser` dibangun di dalam image backend.**
   Saat runtime backend memuat modul itu lewat symlink `node_modules/@easaas/parser`,
   dan Node mencari dependensinya (ioredis, cheerio) dari direktori parser.
   Stage `build` di `backend/Dockerfile` menjalankan
   `cd packages/parser && npm run build && cd ../backend && npm run build`.
   Jangan menghapus bagian parser dari rantai ini.

3. **Jangan pakai pola `**/dist` di `.dockerignore` root** tanpa mengecek
   `backend/Dockerfile`. Yang boleh dikecualikan: `backend/dist` dan
   `packages/parser/dist` (keduanya dibangun ulang di image).

4. **`NEXT_PUBLIC_*` di-bake saat build, bukan saat runtime.**
   Mengisinya lewat `environment:` di compose saja tidak cukup — harus lewat
   `build.args` (sudah dilakukan). Kalau URL API salah di production, periksa
   args, bukan environment.

5. **`npm ci`, bukan `npm install`,** di semua Dockerfile: mengikuti
   `package-lock.json` persis.

6. **Chromium hanya di image `parser-worker`.** Image backend menyetel
   `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`; worker memakai paket Alpine
   (`apk add chromium`) + `PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser`.
   Jangan menambahkan Chromium ke image API.

7. **`import 'dotenv/config'` harus baris impor pertama di
   `backend/src/index.ts`.** `middleware/auth.ts` melempar `Error` saat
   `JWT_SECRET` belum ada pada saat modul di-import, dan impor rute berjalan
   sebelum kode manapun di index dieksekusi.

8. **`frontend/public/` harus tetap ada.** `frontend/Dockerfile` melakukan
   `COPY --from=builder /app/public ./public`; direktori kosong/hilang membuat
   build image gagal.

---

## 6. Skema database

- `packages/database/migrations/001_initial_schema.sql` = skema dasar.
- Runner: `backend/src/scripts/sql-runner.ts` (dipakai `migrate.ts` dan `seed.ts`).
- Tabel ledger: `schema_migrations(filename, applied_at)`.
- Seed bersifat **idempoten** (aman dijalankan berulang).
- Kalau menambah tabel, cek dulu apakah punya kolom `updated_at` sebelum
  memasukkannya ke blok trigger `set_updated_at` — trigger menimpa nama tabel
  secara eksplisit dan akan gagal di plpgsql untuk tabel tanpa kolom itu.
- Kolom `status` memakai enum yang sudah didefinisikan di migrasi. Jangan
  mengirim nilai di luar enum itu dari API (mis. `pending` harus ada di enum
  kalau API menulisnya).

---

## 7. Konvensi kode

- **`logAudit` menerima SATU objek**, bukan argumen posisi:
  ```ts
  await logAudit({ userId, action, entityType, entityId, newValues, ipAddress, userAgent });
  ```
  Semua 16 call site sudah seragam ke bentuk ini. Jangan kembali ke gaya posisi.
- Handler mengembalikan `res.status(...).json({ error: '...' })`; pesan error
  untuk user dalam Bahasa Indonesia.
- Validasi input dilakukan **sebelum** menyentuh database. Contoh:
  `POST /api/backtest/upload` memvalidasi `ea_id` sebagai UUID dan memastikan
  EA-nya ada (400/404), karena skema menyatakan `backtest_data.ea_id`
  `UUID NOT NULL REFERENCES eas(id)` — tanpa validasi, kesalahan menjadi 500.
- Rute yang butuh login dipasangi `authenticateJWT` di level router
  (`/api/users`, `/api/payments`, `/api/backtest`, `/api/admin`).
- Frontend: halaman admin di `/admin`, dijaga di `frontend/middleware.ts`.

---

## 8. Verifikasi sebelum menyatakan selesai

Jalankan dan **periksa exit code secara langsung** (jangan lewat pipe `| tail`;
pipe membuat exit code yang terlihat adalah exit code `tail`, bukan build):

```bash
cd backend  && npm run build > ../backend-tsc.log 2>&1; echo "exit=$?"
cd packages/parser && npx tsc --noEmit; echo "exit=$?"
cd packages/parser && npm test; echo "exit=$?"
cd frontend && npm run build > ../frontend-next-build.log 2>&1; echo "exit=$?"
```

Frontend: `next build` juga menjalankan type-check seluruh `app/`. Kegagalan di
satu halaman menghentikan seluruh build, jadi hasil build = verifikasi tipe
frontend.

---

## 9. Temuan yang BELUM dibereskan (Gelombang 4/5)

Ini disengaja tidak diubah saat gelombang perbaikan awal — kandidat kerja
berikutnya. Jangan dianggap sudah aman:

| # | Lokasi | Masalah |
|---|--------|---------|
| 1 | `backend/src/index.ts` | `cors()` terbuka untuk semua origin. Seharusnya daftar asal dari `FRONTEND_URL`. |
| 2 | `backend/src/index.ts` | `app.set('trust proxy', ...)` belum disetel. Di belakang nginx, `express-rate-limit` menghitung limit per-IP proxy, bukan per user asli. |
| 3 | `backend/src/db.ts` | ~~Saat `DB_SSL=true`, `rejectUnauthorized: false`~~ **SELESAI:** `db.ts` kini memverifikasi sertifikat di production (rejectUnauthorized default true); opt-out eksplisit hanya via `DB_SSL_REJECT_UNAUTHORIZED=false` untuk dev self-signed. |
| 4 | `backend/src/controllers/payment.controller.ts` | ~~Webhook tanpa verifikasi signature~~ **SELESAI (P0-3):** Stripe (HMAC-SHA256 + tolerance timestamp), Midtrans (MD5 orderId+status+grossAmount+key), dan Xendit (callback token) diverifikasi dengan timing-safe comparison; gagal verifikasi → 401. Diuji di `tests/webhooks.test.ts` & `tests/payment.controller.test.ts`. |
| 5 | — | ~~Tidak ada `INSERT INTO licenses`~~ **SELESAI (P2-5/P2-6):** `activateSubscriptionAfterPayment` menerbitkan lisensi idempoten saat webhook `paid`; diuji end-to-end (checkout → paid → license → validate → bind). |
| 6 | `frontend/app/**` | ~~Hampir semua halaman mock~~ **SELESAI (P2-2/3/4):** katalog/detail EA, dashboard user, dan admin memanggil `lib/api.ts`; tidak ada `MOCK_*` tersisa. |
| 7 | `backend/src/controllers/backtest.controller.ts` | ~~`file_path` nama mentah~~ **SELESAI (P1-7):** nama file disanitasi (basename aman + UUID) mencegah path traversal. |
| 8 | `backend/src/utils/audit.ts` | ~~Kegagalan tulis audit ditelan~~ **SELESAI:** `logAudit` kini fail-closed (melempar) secara default; jalur non-kritis (webhook) memakai `{ bestEffort: true }`. Diuji di `tests/audit.test.ts`. |
| 9 | `nginx/nginx.conf` | ~~Blok HTTPS terkomentasi~~ **SELESAI (P1-1):** blok HTTPS aktif + redirect HTTP→HTTPS + service `certbot` renewal; live deployment tinggal isi `DOMAIN` di `.env` & terbitkan sertifikat. |
| 10 | repo | ~~Belum `git init`, belum ada CI~~ **SELESAI:** repo sudah ter-init (HEAD `b6cad3b`) dan CI aktif di `.github/workflows/ci.yml` (build/lint/test/db-tests/docker-build + `npm audit`). |

---

## 10. Yang tidak boleh diubah tanpa izin eksplisit

- Nilai secret contoh di `.env` nyata (file `.env` ada di working tree).
- Struktur `packages/database/migrations/001_initial_schema.sql` yang sudah
  diterapkan ke database orang lain (migrasi berikutnya = file baru `002_*.sql`,
  bukan mengedit `001_*`).
- `docs/` dan `mql5/` (aset referensi pemilik proyek).
