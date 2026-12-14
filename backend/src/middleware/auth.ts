import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../db';

export interface AuthRequest extends Request {
  user?: AccessTokenPayload;
}

/** Klaim access token yang dipakai di seluruh aplikasi. */
export interface AccessTokenPayload {
  id: string;
  email: string;
  role: string;
}

/**
 * Gagal cepat saat startup jika variabel wajib kosong.
 * Hasilnya diberi tipe `string` (bukan `string | undefined`) sehingga
 * JWT_SECRET bisa dipakai langsung oleh jwt.verify/jwt.sign tanpa cast.
 */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} environment variable is required`);
  }
  return value;
}

const JWT_SECRET: string = requireEnv('JWT_SECRET');

/**
 * Middleware autentikasi JWT. Memverifikasi token, lalu memastikan akun masih
 * aktif di database (is_active = true). Akun yang dinonaktifkan/revoke ditolak
 * meskipun token lama belum kedaluwarsa.
 */
export async function authenticateJWT(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  let token: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else {
    // Fallback ke cookie HttpOnly `token` (digunakan oleh browser/Spa)
    token = req.cookies?.token;
  }

  if (!token) {
    res.status(401).json({ error: 'Token akses diperlukan' });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AccessTokenPayload;

    // Cek status aktif akun di database. Token valid saja tidak cukup: akun
    // yang di-revoke / dinonaktifkan harus kehilangan akses segera.
    const { rows } = await pool.query('SELECT is_active FROM users WHERE id = $1', [decoded.id]);
    if (rows.length === 0 || !rows[0].is_active) {
      res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan' });
      return;
    }

    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Token tidak valid atau kedaluwarsa' });
  }
}

/**
 * Middleware RBAC: hanya izinkan role yang diizinkan.
 * Contoh: requireRole('admin') atau requireRole('admin', 'super_admin')
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Autentikasi diperlukan' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Akses ditolak: role tidak diizinkan' });
      return;
    }

    next();
  };
}

/**
 * Middleware opsi: mencoba verifikasi token jika ada, tapi tidak mengharuskan.
 * Berguna untuk endpoint publik yang bisa diakses dengan atau tanpa login.
 */
export function optionalAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AccessTokenPayload;
    req.user = decoded;
  } catch {
    // Token invalid, abaikan (anonymous)
  }

  next();
}

/**
 * JWT_EXPIRES_IN diterima sebagai durasi singkat ("7d", "24h", "45m", "3600"),
 * dikonversi ke detik supaya tidak bergantung pada tipe string literal `ms`
 * milik @types/jsonwebtoken. Nilai tak dikenal jatuh ke default 7 hari.
 */
function accessTokenTtlSeconds(): number {
  const raw = (process.env.JWT_EXPIRES_IN ?? '7d').trim().toLowerCase();
  const match = /^(\d+)(s|m|h|d)?$/.exec(raw);
  if (!match) {
    console.warn(`JWT_EXPIRES_IN "${raw}" tidak dikenali, memakai default 7d`);
    return 7 * 24 * 60 * 60;
  }
  const units: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return parseInt(match[1], 10) * units[match[2] ?? 's'];
}

/**
 * Generate JWT access token.
 */
export function generateAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: accessTokenTtlSeconds() });
}

/**
 * Hash password dengan bcrypt.
 */
export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import('bcryptjs');
  const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS ?? '12', 10);
  return bcrypt.hash(password, saltRounds);
}

/**
 * Verifikasi password terhadap hash.
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import('bcryptjs');
  return bcrypt.compare(password, hash);
}