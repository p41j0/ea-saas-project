import { Response } from 'express';
import { validationResult } from 'express-validator';
import crypto from 'crypto';
import { pool } from '../db';
import { AuthRequest } from '../middleware/auth';
import { logAudit } from '../utils/audit';

/**
 * Cek kesesuaian EA (ea_id) terhadap lisensi. Dipanggil sebelum binding akun.
 */
export async function validateLicense(req: AuthRequest, res: Response) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: 'Input tidak valid', errors: errors.array() });
  }

  const { license_key, account_number, ea_id } = req.body;
  const clientIp = req.ip;
  const hmacSecret = process.env.LICENSE_HMAC_SECRET;

  try {
    const { rows } = await pool.query(
      `SELECT l.id, l.license_key, l.user_id, l.ea_id, l.max_accounts, l.expires_at, l.is_active,
              l.revoked_at, l.revoked_reason, l.version as license_version
       FROM licenses l WHERE l.license_key = $1`,
      [license_key]
    );

    if (rows.length === 0) {
      await logAudit({
        userId: req.user?.id,
        action: 'license_validate_failed',
        entityType: 'license',
        newValues: { reason: 'not_found', account_number },
        ipAddress: clientIp,
        userAgent: req.headers['user-agent'],
      });
      return res.status(401).json({ success: false, message: 'Kunci lisensi tidak ditemukan', expires_at: null });
    }

    const lic = rows[0];

    if (!lic.is_active || lic.revoked_at) {
      return res.status(403).json({ success: false, message: 'Lisensi tidak aktif atau telah dicabut', expires_at: lic.expires_at });
    }

    if (lic.expires_at && new Date(lic.expires_at) < new Date()) {
      return res.status(403).json({ success: false, message: 'Lisensi telah kedaluwarsa', expires_at: lic.expires_at });
    }

    // EA harus cocok dengan lisensi bila dikirim.
    if (ea_id && ea_id !== lic.ea_id) {
      return res.status(403).json({ success: false, message: 'EA tidak sesuai dengan lisensi', expires_at: lic.expires_at });
    }

    // Per-EA secret (HMAC): bila dikonfigurasi, pembaca wajib mengirim tanda
    // tangan yang valid. Kompatibel mundur: tanpa env ini, validasi HMAC dilewati.
    if (hmacSecret) {
      const signature = req.header('x-license-signature') || '';
      const expected = crypto
        .createHmac('sha256', `${hmacSecret}:${lic.ea_id}`)
        .update(`${license_key}|${account_number}`)
        .digest('hex');
      const a = Buffer.from(signature);
      const b = Buffer.from(expected);
      const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
      if (!ok) {
        await logAudit({
          userId: req.user?.id,
          action: 'license_validate_failed',
          entityType: 'license',
          entityId: lic.id,
          newValues: { reason: 'hmac_invalid', account_number, ea_id },
          ipAddress: clientIp,
          userAgent: req.headers['user-agent'],
        });
        return res.status(403).json({ success: false, message: 'Tanda tangan lisensi tidak valid', expires_at: lic.expires_at });
      }
    }

    // Binding akun dilakukan dalam transaksi dengan FOR UPDATE pada lisensi
    // agar penghitungan max_accounts tidak balapan antar request paralel.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const lockRes = await client.query(
        `SELECT id, max_accounts FROM licenses WHERE id = $1 FOR UPDATE`,
        [lic.id]
      );
      const locked = lockRes.rows[0];

      const accRows = await client.query(
        'SELECT account_number FROM license_accounts WHERE license_id = $1',
        [lic.id]
      );
      const boundAccounts = accRows.rows.map((r: any) => r.account_number);

      if (!boundAccounts.includes(account_number)) {
        if (boundAccounts.length >= locked.max_accounts) {
          await client.query('ROLLBACK');
          return res.status(403).json({
            success: false,
            message: 'Jumlah akun telah mencapai batas maksimal',
            expires_at: lic.expires_at,
            max_accounts: locked.max_accounts,
          });
        }
        await client.query(
          'INSERT INTO license_accounts (license_id, account_number, ip_address) VALUES ($1, $2, $3)',
          [lic.id, account_number, clientIp]
        );
        boundAccounts.push(account_number);
      }

      await client.query(
        'UPDATE license_accounts SET last_validated_at = NOW(), ip_address = $1 WHERE license_id = $2 AND account_number = $3',
        [clientIp, lic.id, account_number]
      );

      await client.query('COMMIT');

      await logAudit({
        userId: req.user?.id,
        action: 'license_validate_success',
        entityType: 'license',
        entityId: lic.id,
        newValues: { account_number, ea_id },
        ipAddress: clientIp,
        userAgent: req.headers['user-agent'],
      });

      return res.json({
        success: true,
        license_key: lic.license_key,
        account_number,
        ea_id: lic.ea_id,
        max_accounts: locked.max_accounts,
        bound_accounts: boundAccounts,
        expires_at: lic.expires_at,
        is_lifetime: !lic.expires_at,
        message: 'Lisensi valid',
      });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server', expires_at: null });
  }
}
