import { parseWithCheerio } from './cheerio-parser';
import { parseWithPuppeteer } from './puppeteer-fallback';
import { transformToAnalytics } from './transform';
import Redis from 'ioredis';
import { Pool } from 'pg';

/**
 * Konfigurasi koneksi Redis untuk antrian parsing backtest.
 * Antrian digunakan untuk memproses parsing HTML secara asynchronous
 * agar tidak memblokir request HTTP utama.
 *
 * Koneksi dibuat SAAT PERTAMA DIPAKAI, bukan pada saat modul di-load.
 * backend meng-import paket ini hanya untuk `produceParseJob`; dengan koneksi
 * di top level, setiap proses API membuka socket Redis ikut sertanya dan
 * mulai me-retry di latar belakang kalau REDIS_URL salah/tidak ada.
 */
const QUEUE_NAME = 'ea:parse:backtest';
// Antrian "processing": job dipindah atomik dari QUEUE_NAME via BRPOPLPUSH
// supaya kalau worker mati di tengah proses, job tidak hilang — ia tetap
// tercatat di daftar processing dan bisa dipulihkan/didapati kembali.
const PROCESSING_QUEUE = 'ea:parse:backtest:processing';

let client: Redis | null = null;
let dbPool: Pool | null = null;

function redis(): Redis {
  if (!client) {
    client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
    });
    client.on('error', (err) => {
      console.error('Redis error (parser queue):', err.message);
    });
  }
  return client;
}

// Pool Postgres untuk menulis status/result ke tabel backtest_data.
// Dibuat lazy supaya proses yang hanya memanggil produceParseJob tidak membuka
// koneksi DB yang tidak perlu.
function db(): Pool {
  if (!dbPool) {
    dbPool = new Pool({ connectionString: process.env.DATABASE_URL });
    dbPool.on('error', (err) => {
      console.error('Unexpected PostgreSQL client error (parser):', err);
    });
  }
  return dbPool;
}

export interface ParseJob {
  backtestId: string;
  filePath: string;
  html: string;
}

/**
 * Produce tugas parsing ke antrian Redis.
 * Dipanggil oleh backend setelah menerima upload file HTML backtest.
 */
export async function produceParseJob(job: ParseJob): Promise<void> {
  await redis().rpush(QUEUE_NAME, JSON.stringify(job));
}

/**
 * Perbarui status satu backtest di Postgres.
 */
async function setJobStatus(backtestId: string, status: string, fields?: { parsed_data?: unknown; error_message?: string }): Promise<void> {
  const pool = db();
  if (status === 'parsed' && fields?.parsed_data !== undefined) {
    await pool.query(
      `UPDATE backtest_data SET status = 'parsed', parsed_data = $1, parsed_at = NOW(), error_message = NULL, updated_at = NOW()
       WHERE id = $2`,
      [JSON.stringify(fields.parsed_data), backtestId]
    );
  } else if (status === 'failed') {
    await pool.query(
      `UPDATE backtest_data SET status = 'failed', error_message = $1, parsed_at = NULL, updated_at = NOW()
       WHERE id = $2`,
      [fields?.error_message ?? 'Gagal mem-parse laporan', backtestId]
    );
  } else {
    await pool.query(
      `UPDATE backtest_data SET status = $1, updated_at = NOW() WHERE id = $2`,
      [status, backtestId]
    );
  }
}

/**
 * Proses satu job: set status parsing, jalankan parser, tulis hasil/error ke DB.
 */
async function processOneJob(job: ParseJob): Promise<void> {
  try {
    await setJobStatus(job.backtestId, 'parsing');

    // Coba parser utama (Cheerio)
    let result = parseWithCheerio({ html: job.html, source: 'auto' });

    // Fallback ke Puppeteer jika Cheerio gagal
    if (!result.success) {
      result = await parseWithPuppeteer(job.html);
    }

    if (!result.success || !result.data) {
      await setJobStatus(job.backtestId, 'failed', { error_message: result.error ?? 'Gagal mem-parse laporan' });
      return;
    }

    // Transformasi ke format analitik
    const analytics = transformToAnalytics(result.data);
    const final = { ...result.data, ...analytics };

    await setJobStatus(job.backtestId, 'parsed', { parsed_data: final });
  } catch (err: any) {
    await setJobStatus(job.backtestId, 'failed', { error_message: err.message ?? 'Gagal mem-parse laporan' });
  }
}

/**
 * Satu loop consumer. Memindahkan job dari antrian utama ke daftar processing
 * secara atomik (BRPOPLPUSH), memprosesnya, lalu menghapusnya dari daftar
 * processing. Mengembalikan kontrol saat antrian kosong melebihi timeout.
 */
async function consumeLoop(): Promise<void> {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const raw = await redis().brpoplpush(QUEUE_NAME, PROCESSING_QUEUE, 2);
    if (!raw) {
      continue;
    }

    let job: ParseJob;
    try {
      job = JSON.parse(raw);
    } catch {
      // Job tidak valid — hapus dari processing dan lanjut.
      await redis().lrem(PROCESSING_QUEUE, 1, raw);
      continue;
    }

    try {
      await processOneJob(job);
    } finally {
      // Job selesai (sukses/gagal) — lepaskan dari daftar processing.
      await redis().lrem(PROCESSING_QUEUE, 1, raw);
    }
  }
}

/**
 * Consumer antrian parsing. Menjalankan `concurrency` loop konsumen paralel.
 * Setiap loop memindahkan job secara atomik (BRPOPLPUSH), memprosesnya, dan
 * menulis hasil/status ke Postgres (bukan hanya Redis).
 */
export async function consumeParseJobs(concurrency = 2): Promise<void> {
  const workers: Promise<void>[] = [];
  for (let i = 0; i < concurrency; i++) {
    workers.push(consumeLoop());
  }
  // Loop berjalan selamanya; Promise hanya settle jika terjadi error fatal.
  await Promise.all(workers);
}

/**
 * Jalankan consumer jika file ini dieksekusi langsung dengan flag --worker.
 */
if (require.main === module && process.argv.includes('--worker')) {
  consumeParseJobs(parseInt(process.env.PARSER_CONCURRENCY ?? '2', 10)).catch((err) => {
    console.error('Parser worker error:', err);
    process.exit(1);
  });
}
