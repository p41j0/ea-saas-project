import bcrypt from 'bcryptjs';
import { hashPassword, comparePassword } from '../src/middleware/auth';

// P1-9: memastikan format hash di seed.sql (pgcrypto `gen_salt('bf')` yang
// menghasilkan prefix `$2a$`) kompatibel dengan bcryptjs. bcryptjs.hashSync
// juga menghasilkan prefix `$2a$`, jadi kedua implementasi dapat saling
// memverifikasi hash.
describe('seed/bcryptjs compatibility (P1-9)', () => {
  it('bcryptjs menghasilkan prefix $2a$ (sama dengan pgcrypto bf)', async () => {
    const hash = bcrypt.hashSync('admin123', 10);
    expect(hash.startsWith('$2a$')).toBe(true);
  });

  it('hashPassword + comparePassword cocok untuk password seed admin123/buyer123', async () => {
    for (const plain of ['admin123', 'buyer123']) {
      const hash = await hashPassword(plain);
      expect(hash.startsWith('$2a$')).toBe(true);
      expect(await comparePassword(plain, hash)).toBe(true);
      expect(await comparePassword('wrong', hash)).toBe(false);
    }
  });

  it('comparePassword memverifikasi hash $2a$ yang dihasilkan bcryptjs (setara pgcrypto)', async () => {
    // Simulasi hash yang disimpan oleh pgcrypto (prefix $2a$).
    const pgcryptoStyle = bcrypt.hashSync('admin123', 6);
    expect(pgcryptoStyle.startsWith('$2a$')).toBe(true);
    expect(await comparePassword('admin123', pgcryptoStyle)).toBe(true);
  });
});
