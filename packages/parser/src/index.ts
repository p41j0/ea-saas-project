import { parseWithCheerio } from './cheerio-parser';
import { parseWithPuppeteer } from './puppeteer-fallback';
import { transformToAnalytics } from './transform';
import Redis from 'ioredis';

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

let client: Redis | null = null;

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
 * Consumer antrian parsing. Menghapus satu tugas dari antrian,
 * mencoba parse dengan Cheerio, fallback ke Puppeteer jika gagal,
 * lalu transformasi ke format analistik dan simpan hasilnya ke Redis hash.
 */
export async function consumeParseJobs(concurrency = 2): Promise<void> {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const raw = await redis().lpop(QUEUE_NAME);
    if (!raw) {
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }

    let job: ParseJob;
    try {
      job = JSON.parse(raw);
    } catch {
      continue;
    }

    // Coba parser utama (Cheerio)
    let result = parseWithCheerio({ html: job.html, source: 'auto' });

    // Fallback ke Puppeteer jika Cheerio gagal
    if (!result.success) {
      result = await parseWithPuppeteer(job.html);
    }

    if (!result.success || !result.data) {
      await redis().hset(`backtest:error:${job.backtestId}`, {
        error: result.error ?? 'Unknown parse error',
        status: 'failed',
        updated_at: new Date().toISOString(),
      });
      continue;
    }

    // Transformasi ke format analitik
    const analytics = transformToAnalytics(result.data);
    const final = { ...result.data, ...analytics };

    // Simpan hasil parsing ke Redis hash
    await redis().hset(`backtest:result:${job.backtestId}`, {
      data: JSON.stringify(final),
      status: 'parsed',
      parsed_at: new Date().toISOString(),
    });
  }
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