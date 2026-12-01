import { Router } from 'express';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import { validateLicense } from '../controllers/license.controller';
import { optionalAuth } from '../middleware/auth';

const router = Router();

// Rate limiting khusus endpoint validasi lisensi (dibatasi per IP)
const validateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak permintaan validasi, coba lagi nanti' },
});

router.post(
  '/validate',
  validateLimiter,
  // optionalAuth: EA MetaTrader memanggil tanpa token (anonymous), sedangkan
  // validasi dari panel web membawa JWT sehingga userId tercatat di audit log.
  optionalAuth,
  [
    body('license_key').notEmpty().trim(),
    body('account_number').notEmpty().trim().isAlphanumeric(),
    body('ea_id').optional().isUUID(),
    body('version').optional().trim(),
  ],
  validateLicense
);

export default router;