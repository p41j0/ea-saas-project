import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getBrokers,
  getBrokerById,
  trackReferralClick,
} from '../controllers/broker.controller';

const router = Router();

// Rate limit khusus klik referral: mencegah pembanjiran counter klik.
const clickLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak klik referral, coba lagi nanti' },
});

router.get('/', getBrokers);
router.get('/:id', getBrokerById);
router.get('/:id/click', clickLimiter, trackReferralClick);

export default router;