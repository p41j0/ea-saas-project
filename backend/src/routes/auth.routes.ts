import { Router } from 'express';
import {
  register,
  login,
  me,
  changePassword,
  logout,
} from '../controllers/auth.controller';
import { authenticateJWT } from '../middleware/auth';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';

const router = Router();

// Rate limit khusus auth: membatasi percobaan register/login per IP untuk
// menekan brute-force dan pembuatan akun massal.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan, coba lagi nanti' },
});

router.post(
  '/register',
  authLimiter,
  [
    body('email').isEmail().normalizeEmail(),
    body('password').isLength({ min: 6 }),
    body('full_name').optional().trim(),
    // `role` tidak divalidasi di sini: registrasi publik selalu membuat
    // pengguna biasa. Perubahan role hanya lewat PUT /api/admin/users/:id/role.
  ],
  register
);

router.post(
  '/login',
  authLimiter,
  [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty(),
  ],
  login
);

router.get('/me', authenticateJWT, me);

router.post(
  '/change-password',
  authenticateJWT,
  [
    body('current_password').notEmpty(),
    body('new_password').isLength({ min: 6 }),
  ],
  changePassword
);

router.post('/logout', authenticateJWT, logout);

export default router;