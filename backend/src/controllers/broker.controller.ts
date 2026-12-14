import { Request, Response } from 'express';
import { pool } from '../db';

export async function getBrokers(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, logo_url, website_url, referral_url, admin_rating, description, is_active, click_count
       FROM broker_referral
       WHERE is_active = true
       ORDER BY admin_rating DESC, click_count DESC`
    );
    return res.json({ brokers: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat daftar broker' });
  }
}

export async function getBrokerById(req: Request, res: Response) {
  const { id } = req.params;

  try {
    const { rows } = await pool.query(
      'SELECT * FROM broker_referral WHERE id = $1',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Broker tidak ditemukan' });
    }

    return res.json({ broker: rows[0] });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat detail broker' });
  }
}

export async function trackReferralClick(req: Request, res: Response) {
  const { id } = req.params;
  const authReq = req as any;
  const userId = authReq.user?.id ?? null;
  const clientIp = req.ip;
  const userAgent = req.get('User-Agent') ?? null;

  try {
    // Satu pernyataan CTE: catat klik, increment click_count, dan kembalikan
    // referral_url sekaligus — mengurangi 4 query menjadi 1 round-trip.
    // Jika broker tidak ada, FK pada referral_clicks.broker_id memicu error
    // dan ditangani sebagai 404 di bawah.
    const { rows } = await pool.query(
      `WITH click AS (
         INSERT INTO referral_clicks (broker_id, user_id, ip_address, user_agent)
         VALUES ($1, $2, $3, $4)
         RETURNING broker_id
       ),
       inc AS (
         UPDATE broker_referral SET click_count = click_count + 1
         WHERE id = (SELECT broker_id FROM click)
         RETURNING referral_url
       )
       SELECT referral_url FROM inc`,
      [id, userId, clientIp, userAgent]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Broker tidak ditemukan' });
    }

    return res.json({
      redirect_url: rows[0].referral_url,
      message: 'Klik referral tercatat',
    });
  } catch (err: any) {
    // FK violation (22xxx) menandakan broker tidak ada.
    if (err?.code === '23503') {
      return res.status(404).json({ error: 'Broker tidak ditemukan' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Gagal melacak klik referral' });
  }
}