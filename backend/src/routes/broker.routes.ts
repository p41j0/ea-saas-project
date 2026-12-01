import { Router } from 'express';
import {
  getBrokers,
  getBrokerById,
  trackReferralClick,
} from '../controllers/broker.controller';

const router = Router();

router.get('/', getBrokers);
router.get('/:id', getBrokerById);
router.get('/:id/click', trackReferralClick);

export default router;