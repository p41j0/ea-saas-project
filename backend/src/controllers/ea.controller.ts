import { Request, Response } from 'express';
import { pool } from '../db';

// Kolom publik EA — jangan membocorkan seller_id, file_path, atau kolom
// internal lainnya ke katalog publik.
const PUBLIC_COLUMNS = `e.id, e.name, e.slug, e.description, e.short_description,
       e.price, e.currency, e.ea_score, e.risk_grade, e.is_featured,
       e.tags, e.version, e.preview_image_url, e.is_active`;

/**
 * Daftar EA aktif untuk katalog publik. Tidak memerlukan autentikasi.
 */
export async function listEas(req: Request, res: Response) {
  try {
    const { rows } = await pool.query(
      `SELECT ${PUBLIC_COLUMNS}
       FROM eas e
       WHERE e.is_active = true
       ORDER BY e.is_featured DESC, e.created_at DESC
       LIMIT 50`
    );
    return res.json({ eas: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat katalog EA' });
  }
}

/**
 * Detail satu EA publik berdasarkan slug. 404 bila tidak ditemukan/tidak aktif.
 */
export async function getEaBySlug(req: Request, res: Response) {
  const { slug } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT ${PUBLIC_COLUMNS}
       FROM eas e
       WHERE e.slug = $1 AND e.is_active = true`,
      [slug]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'EA tidak ditemukan' });
    }
    return res.json({ ea: rows[0] });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat data EA' });
  }
}
