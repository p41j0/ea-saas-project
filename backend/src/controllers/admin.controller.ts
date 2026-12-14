import { Request, Response } from 'express';
import { pool } from '../db';
import { logAudit } from '../utils/audit';

export async function getDashboardStats(req: Request, res: Response) {
  try {
    const [userCount, eaCount, licenseCount, paymentCount] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM users'),
      pool.query('SELECT COUNT(*) FROM eas WHERE is_active = true'),
      pool.query('SELECT COUNT(*) FROM licenses WHERE is_active = true'),
      pool.query("SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'paid'"),
    ]);

    return res.json({
      total_users: parseInt(userCount.rows[0].count, 10),
      total_eas: parseInt(eaCount.rows[0].count, 10),
      active_licenses: parseInt(licenseCount.rows[0].count, 10),
      total_revenue: parseFloat(paymentCount.rows[0].coalesce),
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat statistik dashboard' });
  }
}

export async function getAllUsers(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      'SELECT id, email, full_name, role, is_active, created_at FROM users ORDER BY created_at DESC'
    );
    return res.json({ users: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat daftar pengguna' });
  }
}

export async function updateUserRole(req: Request, res: Response) {
  const { id } = req.params;
  const { role } = req.body;
  const authReq = req as any;

  if (!['user', 'admin', 'super_admin'].includes(role)) {
    return res.status(400).json({ error: 'Role tidak valid' });
  }

  // Hanya super_admin yang boleh menaikkan role menjadi super_admin atau admin.
  // Admin biasa tidak boleh mengangkat/menurunkan role super_admin.
  if (role === 'super_admin' && authReq.user.role !== 'super_admin') {
    return res.status(403).json({ error: 'Hanya super_admin yang dapat menetapkan role super_admin' });
  }
  if (authReq.user.role !== 'super_admin' && authReq.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak: role tidak diizinkan' });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE users SET role = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, email, full_name, role`,
      [role, id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan' });
    }

    await logAudit({
      userId: authReq.user.id,
      action: 'update_user_role',
      entityType: 'user',
      entityId: id,
      newValues: { new_role: role },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ user: rows[0], message: 'Role berhasil diperbarui' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memperbarui role' });
  }
}

export async function getAllEAs(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      `SELECT e.id, e.name, e.slug, e.price, e.currency, e.is_active, e.is_featured,
              e.ea_score, e.risk_grade, e.tags, e.created_at,
              u.full_name as seller_name
       FROM eas e
       LEFT JOIN users u ON e.seller_id = u.id
       ORDER BY e.created_at DESC`
    );
    return res.json({ eas: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat daftar EA' });
  }
}

export async function uploadEA(req: Request, res: Response) {
  const authReq = req as any;
  const { name, slug, description, version, price, currency } = req.body;

  // Validasi input sebelum menyentuh database.
  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return res.status(400).json({ error: 'Nama EA wajib diisi' });
  }
  if (!slug || typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return res.status(400).json({ error: 'Slug tidak valid (hanya huruf kecil, angka, dan strip)' });
  }
  if (price === undefined || price === null || typeof Number(price) !== 'number' || !Number.isFinite(Number(price)) || Number(price) < 0) {
    return res.status(400).json({ error: 'Harga harus berupa angka positif' });
  }
  if (currency && (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency))) {
    return res.status(400).json({ error: 'Currency tidak valid' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO eas (name, slug, description, version, price, currency, seller_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, name, slug`,
      [name, slug, description, version, price, currency || 'USD', authReq.user.id]
    );

    await logAudit({
      userId: authReq.user.id,
      action: 'ea_upload',
      entityType: 'ea',
      entityId: rows[0].id,
      newValues: { name, slug },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.status(201).json({ ea: rows[0], message: 'EA berhasil diunggah' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal mengunggah EA' });
  }
}

export async function updateEAPrice(req: Request, res: Response) {
  const { id } = req.params;
  const { price } = req.body;
  const authReq = req as any;

  if (price === undefined || price === null || typeof Number(price) !== 'number' || !Number.isFinite(Number(price)) || Number(price) < 0) {
    return res.status(400).json({ error: 'Harga harus berupa angka non-negatif' });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE eas SET price = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, name, price`,
      [price, id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'EA tidak ditemukan' });
    }

    await logAudit({
      userId: authReq.user.id,
      action: 'update_ea_price',
      entityType: 'ea',
      entityId: id,
      newValues: { new_price: price },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ ea: rows[0], message: 'Harga berhasil diperbarui' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memperbarui harga' });
  }
}

export async function getAllLicenses(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      `SELECT l.id, l.license_key, l.max_accounts, l.expires_at, l.is_active,
              l.revoked_at, l.created_at,
              u.email as user_email, e.name as ea_name
       FROM licenses l
       JOIN users u ON l.user_id = u.id
       JOIN eas e ON l.ea_id = e.id
       ORDER BY l.created_at DESC`
    );
    return res.json({ licenses: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat daftar lisensi' });
  }
}

export async function revokeLicense(req: Request, res: Response) {
  const { id } = req.params;
  const { reason } = req.body;
  const authReq = req as any;

  try {
    const { rows } = await pool.query(
      `UPDATE licenses
       SET is_active = false, revoked_at = NOW(), revoked_reason = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, license_key, user_id`,
      [reason ?? 'Dicabut oleh admin', id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Lisensi tidak ditemukan' });
    }

    await logAudit({
      userId: authReq.user.id,
      action: 'license_revoke',
      entityType: 'license',
      entityId: id,
      newValues: { reason },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.json({ license: rows[0], message: 'Lisensi berhasil dicabut' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal mencabut lisensi' });
  }
}

export async function getAuditLogs(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      `SELECT al.id, al.action, al.entity_type, al.entity_id, al.created_at,
              al.ip_address, u.email as user_email
       FROM audit_logs al
       LEFT JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT 100`
    );
    return res.json({ audit_logs: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat audit log' });
  }
}

export async function getAllBacktests(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      `SELECT bd.id, bd.file_name, bd.status, bd.created_at, bd.parsed_at,
              e.name as ea_name, u.email as uploaded_by
       FROM backtest_data bd
       JOIN eas e ON bd.ea_id = e.id
       LEFT JOIN users u ON bd.uploaded_by = u.id
       ORDER BY bd.created_at DESC`
    );
    return res.json({ backtests: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat data backtest' });
  }
}

export async function manageBroker(req: Request, res: Response) {
  const authReq = req as any;
  const { id } = req.params;
  const { name, logo_url, website_url, referral_url, admin_rating, description, is_active } = req.body;

  // Validasi input sebelum menyentuh database.
  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return res.status(400).json({ error: 'Nama broker wajib diisi' });
  }
  if (referral_url && (typeof referral_url !== 'string' || !/^https?:\/\/.+/.test(referral_url))) {
    return res.status(400).json({ error: 'referral_url tidak valid' });
  }
  if (website_url && (typeof website_url !== 'string' || !/^https?:\/\/.+/.test(website_url))) {
    return res.status(400).json({ error: 'website_url tidak valid' });
  }
  if (logo_url && (typeof logo_url !== 'string' || !/^https?:\/\/.+/.test(logo_url))) {
    return res.status(400).json({ error: 'logo_url tidak valid' });
  }
  if (admin_rating !== undefined && admin_rating !== null &&
      (typeof Number(admin_rating) !== 'number' || !Number.isFinite(Number(admin_rating)) || Number(admin_rating) < 0 || Number(admin_rating) > 5)) {
    return res.status(400).json({ error: 'admin_rating harus antara 0 dan 5' });
  }

  try {
    let result;
    if (id) {
      const { rows } = await pool.query(
        `UPDATE broker_referral
         SET name = $1, logo_url = $2, website_url = $3, referral_url = $4,
             admin_rating = $5, description = $6, is_active = $7, updated_at = NOW()
         WHERE id = $8
         RETURNING *`,
        [name, logo_url, website_url, referral_url, admin_rating, description, is_active, id]
      );
      result = rows[0];
      await logAudit({
        userId: authReq.user.id,
        action: 'update_broker',
        entityType: 'broker_referral',
        entityId: id,
        newValues: { name },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
    } else {
      const { rows } = await pool.query(
        `INSERT INTO broker_referral (name, logo_url, website_url, referral_url, admin_rating, description, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [name, logo_url, website_url, referral_url, admin_rating, description, is_active]
      );
      result = rows[0];
      await logAudit({
        userId: authReq.user.id,
        action: 'create_broker',
        entityType: 'broker_referral',
        entityId: result.id,
        newValues: { name },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
    }

    return res.json({ broker: result, message: 'Broker berhasil disimpan' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal menyimpan broker' });
  }
}

export async function getReferralStats(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      `SELECT br.id, br.name, br.referral_url, br.admin_rating, br.click_count,
              COUNT(rc.id) as total_clicks
       FROM broker_referral br
       LEFT JOIN referral_clicks rc ON br.id = rc.broker_id
       GROUP BY br.id, br.name, br.referral_url, br.admin_rating, br.click_count
       ORDER BY br.click_count DESC`
    );
    return res.json({ brokers: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat statistik referral' });
  }
}