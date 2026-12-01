// Isi data contoh untuk pengembangan.
//   npm run seed
// seed.sql dibuat idempoten (ON CONFLICT / WHERE NOT EXISTS) sehingga bisa
// dijalankan lebih dari sekali tanpa baris ganda.
import { closePool, runSqlFile } from './sql-runner';

async function main(): Promise<void> {
  await runSqlFile(process.argv[2] ?? 'packages/database/seeds/seed.sql');
  await closePool();
}

main().catch((err) => {
  console.error('Seed gagal:', err);
  process.exit(1);
});
