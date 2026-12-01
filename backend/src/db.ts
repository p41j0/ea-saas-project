import { Pool } from 'pg';

/**
 * Konfigurasi SSL untuk PostgreSQL.
 * - Di production, sertifikat server harus diverifikasi (rejectUnauthorized: true).
 * - Untuk lingkungan development tanpa SSL, DB_SSL=false atau tidak di-set.
 * - Jika perlu skip verification (mis: sertifikat self-signed di dev),
 *   gunakan DB_SSL_REJECT_UNAUTHORIZED=false untuk kontrol yang lebih granular.
 */
function getSslConfig(): boolean | object {
  if (process.env.NODE_ENV !== 'production' || process.env.DB_SSL !== 'true') {
    return false;
  }

  // Di production, selalu verifikasi sertifikat
  return {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
  };
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: getSslConfig(),
});

pool.on('connect', () => {
  console.log('New PostgreSQL client connected');
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL client error:', err);
});

export default pool;