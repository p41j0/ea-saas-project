import { Request, Response } from 'express';
import { pool } from '../db';
import { produceParseJob } from '@easaas/parser';
import { logAudit } from '../utils/audit';
import crypto from 'crypto';

export async function uploadBacktest(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;
  const { ea_id } = req.body;
  const file = req.file as Express.Multer.File;

  if (!file) {
    return res.status(400).json({ error: 'File backtest HTML diperlukan' });
  }

  // Skema menyatakan backtest_data.ea_id UUID NOT NULL REFERENCES eas(id).
  // Tanpa pemeriksaan ini, ea_id yang hilang/invalid jadi error database
  // (NOT NULL atau FK violation) dan user menerima 500 yang tidak jelas.
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!ea_id || typeof ea_id !== 'string' || !UUID_RE.test(ea_id)) {
    return res.status(400).json({ error: 'ea_id wajib berupa UUID' });
  }

  const fileBuffer = file.buffer;
  const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  const htmlContent = fileBuffer.toString('utf-8');

  // Sanitasi nama file: jangan pernah memakai nama mentah dari klien (bisa
  // berisi path traversal seperti `../`). Ambil basename, buang karakter
  // berbahaya, lalu tambahkan hash unik agar nama aman dan bebas tabrakan.
  const safeName = file.originalname
    .split(/[\\/]/)
    .pop()
    ?.replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120) || 'backtest.html';
  const storageName = `${crypto.randomUUID()}-${safeName}`;
  const filePath = `uploads/${storageName}`;

  try {
    const ea = await pool.query('SELECT id FROM eas WHERE id = $1', [ea_id]);
    if (ea.rows.length === 0) {
      return res.status(404).json({ error: 'EA tidak ditemukan' });
    }

    // Simpan metadata backtest ke database
    const { rows } = await pool.query(
      `INSERT INTO backtest_data (ea_id, uploaded_by, file_name, file_path, file_hash, raw_html, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING id`,
      [ea_id, userId, safeName, filePath, fileHash, htmlContent]
    );

    const backtestId = rows[0].id;

    // Produce tugas parsing ke antrian Redis
    await produceParseJob({
      backtestId,
      filePath,
      html: htmlContent,
    });

    await logAudit({
      userId,
      action: 'backtest_upload',
      entityType: 'backtest_data',
      entityId: backtestId,
      newValues: { file_name: file.originalname },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return res.status(202).json({
      backtest_id: backtestId,
      status: 'pending',
      message: 'File backtest diterima, sedang diproses oleh antrian parsing',
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal mengunggah backtest' });
  }
}

export async function getBacktestResult(req: Request, res: Response) {
  const { id } = req.params;
  const authReq = req as any;
  const userId = authReq.user?.id;

  try {
    const { rows } = await pool.query(
      `SELECT bd.id, bd.file_name, bd.status, bd.error_message, bd.parsed_at,
              bd.parsed_data, e.name as ea_name
       FROM backtest_data bd
       JOIN eas e ON bd.ea_id = e.id
       WHERE bd.id = $1 AND (bd.uploaded_by = $2 OR EXISTS (
         SELECT 1 FROM users WHERE id = $2 AND role IN ('admin', 'super_admin')
       ))`,
      [id, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Backtest tidak ditemukan' });
    }

    const backtest = rows[0];

    return res.json({
      backtest_id: backtest.id,
      file_name: backtest.file_name,
      status: backtest.status,
      parsed_at: backtest.parsed_at,
      error_message: backtest.error_message,
      parsed_data: backtest.parsed_data,
      ea_name: backtest.ea_name,
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat hasil backtest' });
  }
}

export async function getMyBacktests(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;

  try {
    const { rows } = await pool.query(
      `SELECT bd.id, bd.file_name, bd.status, bd.created_at, bd.parsed_at,
              e.name as ea_name
       FROM backtest_data bd
       JOIN eas e ON bd.ea_id = e.id
       WHERE bd.uploaded_by = $1
       ORDER BY bd.created_at DESC`,
      [userId]
    );
    return res.json({ backtests: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat daftar backtest' });
  }
}