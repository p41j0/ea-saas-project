import { Request, Response } from 'express';
import { pool } from '../db';
import { logAudit } from '../utils/audit';

export async function getProfile(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;

  try {
    const { rows } = await pool.query(
      'SELECT id, email, full_name, role, is_active, created_at FROM users WHERE id = $1',
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    }

    return res.json({ user: rows[0] });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat profil' });
  }
}

export async function updateProfile(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;
  const { full_name } = req.body;

  try {
    const { rows } = await pool.query(
      `UPDATE users SET full_name = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, email, full_name, role`,
      [full_name, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    }

    await logAudit({
      userId,
      action: 'update_profile',
      entityType: 'user',
      entityId: userId,
      newValues: { full_name },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ user: rows[0], message: 'Profil berhasil diperbarui' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memperbarui profil' });
  }
}

export async function getMyLicenses(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;

  try {
    const { rows } = await pool.query(
      `SELECT l.id, l.license_key, l.max_accounts, l.expires_at, l.is_active,
              l.revoked_at, l.version, l.created_at,
              e.name as ea_name, e.price as ea_price,
              COALESCE(
                (SELECT json_agg(account_number) FROM license_accounts la WHERE la.license_id = l.id),
                '[]'::jsonb
              ) as bound_accounts
       FROM licenses l
       JOIN eas e ON l.ea_id = e.id
       WHERE l.user_id = $1
       ORDER BY l.created_at DESC`,
      [userId]
    );

    // bound_accounts datang sebagai array JSON dari json_agg; normalisasi
    // ke array string agar konsisten dipakai di frontend.
    const licenses = rows.map((r) => ({
      ...r,
      bound_accounts: Array.isArray(r.bound_accounts) ? r.bound_accounts : [],
    }));

    return res.json({ licenses });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat lisensi' });
  }
}

export async function getMySubscriptions(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;

  try {
    const { rows } = await pool.query(
      `SELECT s.id, s.plan, s.status, s.starts_at, s.ends_at, s.auto_renew,
              p.amount, p.currency, p.provider, p.status as payment_status
       FROM subscriptions s
       LEFT JOIN payments p ON s.payment_id = p.id
       WHERE s.user_id = $1
       ORDER BY s.created_at DESC`,
      [userId]
    );

    return res.json({ subscriptions: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat langganan' });
  }
}