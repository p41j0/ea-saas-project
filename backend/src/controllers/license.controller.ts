import { Response } from 'express';
import { validationResult } from 'express-validator';
import { pool } from '../db';
import { AuthRequest } from '../middleware/auth';
import { logAudit } from '../utils/audit';

export async function validateLicense(req: AuthRequest, res: Response) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: 'Input tidak valid', errors: errors.array() });
  }

  const { license_key, account_number, ea_id, version } = req.body;
  const clientIp = req.ip;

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

    const accRows = await pool.query('SELECT account_number FROM license_accounts WHERE license_id = $1', [lic.id]);
    const boundAccounts = accRows.rows.map(r => r.account_number);

    if (!boundAccounts.includes(account_number)) {
      if (boundAccounts.length >= lic.max_accounts) {
        return res.status(403).json({
          success: false,
          message: 'Jumlah akun telah mencapai batas maksimal',
          expires_at: lic.expires_at,
          max_accounts: lic.max_accounts,
        });
      }
      await pool.query(
        'INSERT INTO license_accounts (license_id, account_number, ip_address) VALUES ($1, $2, $3)',
        [lic.id, account_number, clientIp]
      );
      boundAccounts.push(account_number);
    }

    await pool.query(
      'UPDATE license_accounts SET last_validated_at = NOW(), ip_address = $1 WHERE license_id = $2 AND account_number = $3',
      [clientIp, lic.id, account_number]
    );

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
      max_accounts: lic.max_accounts,
      bound_accounts: boundAccounts,
      expires_at: lic.expires_at,
      is_lifetime: !lic.expires_at,
      message: 'Lisensi valid',
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server', expires_at: null });
  }
}