import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { pool } from '../db';
import {
  hashPassword,
  comparePassword,
  generateAccessToken,
} from '../middleware/auth';
import { logAudit } from '../utils/audit';

/**
 * Opsi cookie `token` yang di-set backend.
 * Secure hanya di production (lebih dulu aktifkan HTTPS per P1-1);
 * SameSite=Lax untuk development.
 */
function setTokenCookie(res: Response, token: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    'token=' + token,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    isProd ? 'Secure' : '',
    'Max-Age=' + 7 * 24 * 60 * 60, // 7 hari, selaras dengan JWT_EXPIRES_IN default
  ];
  res.append('Set-Cookie', parts.filter(Boolean).join('; '));
}

function clearTokenCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    'token=',
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    isProd ? 'Secure' : '',
    'Max-Age=0',
  ];
  res.append('Set-Cookie', parts.filter(Boolean).join('; '));
}

export async function register(req: Request, res: Response) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Input tidak valid', details: errors.array() });
  }

  // `role` sengaja TIDAK dibaca dari body: peningkatan role hanya lewat
  // PUT /api/admin/users/:id/role yang sudah dilindungi requireRole.
  const { email, password, full_name } = req.body;
  const clientIp = req.ip;

  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email sudah terdaftar' });
    }

    const passwordHash = await hashPassword(password);
    const userRole = 'user';

    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, full_name, role, created_at`,
      [email, passwordHash, full_name ?? null, userRole]
    );

    const user = rows[0];

    await logAudit({
      userId: user.id,
      action: 'user_register',
      entityType: 'user',
      entityId: user.id,
      newValues: { email, role: userRole },
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'],
    });

    const token = generateAccessToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    setTokenCookie(res, token);

    return res.status(201).json({
      user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role },
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal mendaftarkan pengguna' });
  }
}

export async function login(req: Request, res: Response) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Input tidak valid', details: errors.array() });
  }

  const { email, password } = req.body;
  const clientIp = req.ip;

  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (rows.length === 0) {
      await logAudit({
        action: 'login_failed',
        entityType: 'user',
        newValues: { email, reason: 'not_found' },
        ipAddress: clientIp,
        userAgent: req.headers['user-agent'],
      });
      return res.status(401).json({ error: 'Email atau password salah' });
    }

    const user = rows[0];

    if (!user.is_active) {
      return res.status(403).json({ error: 'Akun tidak aktif' });
    }

    const isValid = await comparePassword(password, user.password_hash);
    if (!isValid) {
      await logAudit({
        userId: user.id,
        action: 'login_failed',
        entityType: 'user',
        entityId: user.id,
        newValues: { reason: 'wrong_password' },
        ipAddress: clientIp,
        userAgent: req.headers['user-agent'],
      });
      return res.status(401).json({ error: 'Email atau password salah' });
    }

    await logAudit({
      userId: user.id,
      action: 'login_success',
      entityType: 'user',
      entityId: user.id,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'],
    });

    const token = generateAccessToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    setTokenCookie(res, token);

    return res.json({
      user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role },
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal login' });
  }
}

export async function logout(_req: Request, res: Response) {
  clearTokenCookie(res);
  return res.json({ message: 'Berhasil keluar' });
}

export async function me(req: Request, res: Response) {
  // req.user diisi oleh authenticateJWT middleware
  const authReq = req as any;
  if (!authReq.user) {
    return res.status(401).json({ error: 'Autentikasi diperlukan' });
  }
  return res.json({ user: authReq.user });
}

export async function changePassword(req: Request, res: Response) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: 'Input tidak valid', details: errors.array() });
  }

  const authReq = req as any;
  const userId = authReq.user?.id;
  const { current_password, new_password } = req.body;

  try {
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    }

    const isValid = await comparePassword(current_password, rows[0].password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Password saat ini salah' });
    }

    const newHash = await hashPassword(new_password);
    await pool.query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, userId]);

    await logAudit({
      userId,
      action: 'change_password',
      entityType: 'user',
      entityId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ message: 'Password berhasil diubah' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal mengubah password' });
  }
}