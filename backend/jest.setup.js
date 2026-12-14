// Variabel env wajib untuk modul backend (middleware/auth.ts melempar Error
// bila JWT_SECRET belum ada saat modul di-import). Disetel sebelum test file
// dimuat sehingga impor modul tidak gagal.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret';
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
