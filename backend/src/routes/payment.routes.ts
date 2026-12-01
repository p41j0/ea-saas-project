import { Router } from 'express';
import {
  createCheckout,
  handleWebhook,
  getMyPayments,
  getInvoice,
} from '../controllers/payment.controller';
import { authenticateJWT } from '../middleware/auth';

const router = Router();

// Webhook endpoint tidak memerlukan autentikasi JWT
// Payment gateway (Stripe, Midtrans, Xendit) akan memanggil endpoint ini
// dengan signature yang sudah divalidasi di controller
router.post('/webhook/:provider', handleWebhook);

// Routes yang lain memerlukan JWT authentication
router.use(authenticateJWT);

router.post('/checkout', createCheckout);
router.get('/payments', getMyPayments);
router.get('/invoice/:id', getInvoice);

export default router;