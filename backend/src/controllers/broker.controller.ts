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
    // Cek apakah broker ada
    const brokerCheck = await pool.query('SELECT id FROM broker_referral WHERE id = $1', [id]);
    if (brokerCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Broker tidak ditemukan' });
    }

    // Catat klik referral
    await pool.query(
      `INSERT INTO referral_clicks (broker_id, user_id, ip_address, user_agent)
       VALUES ($1, $2, $3, $4)`,
      [id, userId, clientIp, userAgent]
    );

    // Increment click_count
    await pool.query(
      'UPDATE broker_referral SET click_count = click_count + 1 WHERE id = $1',
      [id]
    );

    // Redirect ke referral URL (dalam API, return URL untuk frontend redirect)
    const { rows } = await pool.query(
      'SELECT referral_url FROM broker_referral WHERE id = $1',
      [id]
    );

    return res.json({
      redirect_url: rows[0].referral_url,
      message: 'Klik referral tercatat',
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal melacak klik referral' });
  }
}