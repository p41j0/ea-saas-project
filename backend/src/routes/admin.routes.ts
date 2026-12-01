import { Router } from 'express';
import {
  getDashboardStats,
  getAllUsers,
  updateUserRole,
  getAllEAs,
  uploadEA,
  updateEAPrice,
  getAllLicenses,
  revokeLicense,
  getAuditLogs,
  getAllBacktests,
  manageBroker,
  getReferralStats,
} from '../controllers/admin.controller';
import { authenticateJWT, requireRole } from '../middleware/auth';

const router = Router();

// Semua route admin memerlukan role admin atau super_admin
router.use(authenticateJWT, requireRole('admin', 'super_admin'));

router.get('/dashboard', getDashboardStats);
router.get('/users', getAllUsers);
router.put('/users/:id/role', updateUserRole);
router.get('/eas', getAllEAs);
router.post('/eas', uploadEA);
router.put('/eas/:id/price', updateEAPrice);
router.get('/licenses', getAllLicenses);
router.post('/licenses/:id/revoke', revokeLicense);
router.get('/audit-logs', getAuditLogs);
router.get('/backtests', getAllBacktests);
router.post('/brokers', manageBroker);
router.put('/brokers/:id', manageBroker);
router.get('/referral-stats', getReferralStats);

export default router;