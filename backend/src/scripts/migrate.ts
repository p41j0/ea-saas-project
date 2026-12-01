// Penerapan skema database.
//   npm run migrate              -> semua file di packages/database/migrations
//   npm run migrate 001_x.sql    -> satu file tertentu
//
// File yang sudah tercatat di tabel schema_migrations dilewati, jadi perintah
// ini aman dijalankan berulang kali.
import * as fs from 'fs';
import * as path from 'path';
import { closePool, isApplied, markApplied, resolveSqlDir, runSqlFile } from './sql-runner';

async function main(): Promise<void> {
  const arg = process.argv[2];

  let files: string[];
  if (arg) {
    files = [arg];
  } else {
    const dir = resolveSqlDir('packages/database/migrations');
    files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort(); // 001_, 002_, ... : urutan nama file = urutan penerapan
    console.log(`Direktori migrasi: ${dir}`);
  }

  for (const file of files) {
    const version = path.basename(file);
    if (await isApplied(version)) {
      console.log(`SKIP: ${version} (sudah diterapkan)`);
      continue;
    }
    await runSqlFile(file);
    await markApplied(version);
  }

  await closePool();
}

main().catch((err) => {
  console.error('Migrasi gagal:', err);
  process.exit(1);
});
