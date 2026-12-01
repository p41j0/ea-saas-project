// Runner SQL bersama untuk `npm run migrate` dan `npm run seed`.
// Dulu kedua skrip memakai `psql`, tetapi image node:20-alpine tidak punya
// postgresql-client, jadi perintah itu selalu gagal di container. Runner ini
// memakai pool `pg` yang sudah dipakai aplikasi, sehingga hanya DATABASE_URL
// yang diperlukan.
import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import { pool } from '../db';

/** Direktori SQL di repo, relatif terhadap root workspace. */
const REPO_RELATIVE_DIRS = ['packages/database/migrations', 'packages/database/seeds'];

/**
 * Titik-titik awal tempat file SQL dicari: cwd, direktori backend, dan root
 * repo. Bentuknya berbeda antara `ts-node src/scripts/...` di mesin lokal,
 * `node dist/scripts/...` di dalam image, dan `docker compose exec`.
 */
function baseDirs(): string[] {
  const fromModule = path.resolve(__dirname, '..', '..'); // backend/ (dist/scripts -> backend)
  return [
    process.cwd(),
    fromModule,
    path.resolve(fromModule, '..'),
    path.resolve(fromModule, '..', 'backend'),
  ];
}

export function resolveSqlFile(relative: string): string {
  const candidates: string[] = [];

  for (const base of baseDirs()) {
    candidates.push(path.resolve(base, relative));
    for (const dir of REPO_RELATIVE_DIRS) {
      candidates.push(path.resolve(base, dir, path.basename(relative)));
    }
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  throw new Error(
    `File SQL "${relative}" tidak ditemukan. Dicari di:\n` +
      candidates.map((c) => `  - ${c}`).join('\n')
  );
}

/** Cari direktori SQL, misalnya `packages/database/migrations`. */
export function resolveSqlDir(relative: string): string {
  for (const base of baseDirs()) {
    const candidate = path.resolve(base, relative);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Direktori SQL "${relative}" tidak ditemukan. Dicari dari:\n` +
      baseDirs().map((b) => `  - ${b}`).join('\n')
  );
}

/**
 * Eksekusi satu file SQL sebagai satu transaksi. pg mengirim seluruh isi file
 * sebagai simple query, jadi blok multi-statement dan body `DO $$ ... $$`
 * ditangani langsung oleh PostgreSQL tanpa perlu mengurai titik-koma.
 */
export async function runSqlFile(relative: string): Promise<string> {
  const file = resolveSqlFile(relative);
  const sql = fs.readFileSync(file, 'utf-8');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log(`OK: ${path.basename(file)}`);
    return file;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Pencatatan versi migrasi supaya file yang sudah pernah diterapkan tidak
 * dijalankan dua kali (DDL di 001_initial_schema.sql tidak idempoten).
 */
export async function markApplied(version: string): Promise<void> {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`
  );
  await pool.query(
    `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
    [version]
  );
}

export async function isApplied(version: string): Promise<boolean> {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`
  );
  const { rows } = await pool.query(
    `SELECT 1 FROM schema_migrations WHERE version = $1`,
    [version]
  );
  return rows.length > 0;
}

export async function closePool(): Promise<void> {
  await pool.end();
}
