import { Router } from 'express';
import {
  getProfile,
  updateProfile,
  getMyLicenses,
  getMySubscriptions,
} from '../controllers/user.controller';
import { authenticateJWT, requireRole } from '../middleware/auth';

const router = Router();

// Semua route di bawah ini memerlukan authentication (sudah diatur di app.ts)
router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.get('/licenses', getMyLicenses);
router.get('/subscriptions', getMySubscriptions);

export default router;