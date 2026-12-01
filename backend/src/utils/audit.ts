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

/**
 * Mencatat aktivitas penting ke tabel audit_logs untuk keperluan compliance dan tracking.
 */
export async function logAudit(input: AuditLogInput): Promise<void> {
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
    // Jika gagal mencatat audit, jangan memblokir alur utama
    console.error('Failed to write audit log:', err);
  }
}