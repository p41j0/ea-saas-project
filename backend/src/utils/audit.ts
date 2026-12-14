import { pool } from '../db';

export interface AuditLogInput {
  userId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  oldValues?: any;
  newValues?: any;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuditLogOptions {
  /**
   * true: kegagalan tulis audit hanya dicatat (console.error) tanpa melempar.
   * false (default): kegagalan tulis audit DILEMPAR ke pemanggil (fail-closed)
   * sehingga audit tidak hilang tanpa jejak. Caller di jalur non-kritis yang
   * tidak boleh menggagalkan operasi utama memakai bestEffort: true.
   */
  bestEffort?: boolean;
}

/**
 * Mencatat aktivitas penting ke tabel audit_logs untuk keperluan compliance dan tracking.
 *
 * Secara default kegagalan tulis audit melempar error (fail-closed) agar tidak
 * hilang diam-diam. Untuk jalur yang tidak boleh diblokir oleh audit (mis.
 * webhook pembayaran ber-throughput tinggi), kirim { bestEffort: true }.
 */
export async function logAudit(input: AuditLogInput, options: AuditLogOptions = {}): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        input.userId ?? null,
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        input.oldValues ? JSON.stringify(input.oldValues) : null,
        input.newValues ? JSON.stringify(input.newValues) : null,
        input.ipAddress ?? null,
        input.userAgent ?? null,
      ]
    );
  } catch (err) {
    if (options.bestEffort) {
      // Jalur best-effort: catat dan lanjutkan tanpa memblokir alur utama.
      console.error('Failed to write audit log:', err);
      return;
    }
    // Fail-closed: lempar agar pemanggil tahu audit gagal ditulis.
    throw err;
  }
}