import { Request, Response } from 'express';
import { pool } from '../db';
import { logAudit } from '../utils/audit';
import { randomBytes } from 'crypto';
import {
  verifyStripeWebhook,
  verifyMidtransWebhook,
  verifyXenditWebhook,
  WebhookVerificationResult,
  extractProviderPaymentIds,
  extractProviderStatus,
  mapProviderStatus,
} from '../utils/webhooks';

export async function createCheckout(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;
  const { ea_id, plan, currency, provider } = req.body;

  // Validasi enum plan dan format currency dari sisi server
  const VALID_PLANS: string[] = ['monthly', 'yearly', 'lifetime'];
  if (!plan || typeof plan !== 'string' || !VALID_PLANS.includes(plan)) {
    return res.status(400).json({ error: 'Plan tidak valid' });
  }
  if (!currency || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) {
    return res.status(400).json({ error: 'Currency tidak valid' });
  }
  if (!provider || typeof provider !== 'string') {
    return res.status(400).json({ error: 'Provider wajib diisi' });
  }

  // Harga diambil dari server (eas.price), bukan dari body klien
  const eaResult = await pool.query('SELECT id, price, currency FROM eas WHERE id = $1', [ea_id]);
  if (eaResult.rows.length === 0) {
    return res.status(404).json({ error: 'EA tidak ditemukan' });
  }
  const ea = eaResult.rows[0];
  const amount = ea.price;
  const serverCurrency = ea.currency;

  // provider_payment_id disimpan saat checkout agar webhook bisa mencocokkan pembayaran
  const providerPaymentId = `pay_${crypto.randomUUID()}`;

  try {
    // Buat payment record
    const { rows: paymentRows } = await pool.query(
      `INSERT INTO payments (user_id, ea_id, amount, currency, provider, provider_payment_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING id`,
      [userId, ea_id, amount, serverCurrency, provider, providerPaymentId]
    );

    const payment = paymentRows[0];
    const invoiceNumber = `INV-${payment.id}`;

    await pool.query(
      'UPDATE payments SET invoice_number = $1 WHERE id = $2',
      [invoiceNumber, payment.id]
    );

    // Buat subscription record (pending until payment confirmed)
    const endsAt = plan === 'lifetime' ? null : new Date(Date.now() + getPlanDuration(plan));
    const { rows: subscriptionRows } = await pool.query(
      `INSERT INTO subscriptions (user_id, plan, status, ends_at, payment_id)
       VALUES ($1, $2, 'pending', $3, $4)
       RETURNING id`,
      [userId, plan, endsAt, payment.id]
    );

    // Isi payments.subscription_id agar relasi payment<->subscription punya
    // satu sumber truth (sebelumnya hanya via subscriptions.payment_id).
    const subscriptionId = subscriptionRows[0].id;
    await pool.query(
      'UPDATE payments SET subscription_id = $1 WHERE id = $2',
      [subscriptionId, payment.id]
    );

    await logAudit({
      userId,
      action: 'payment_create',
      entityType: 'payment',
      entityId: payment.id,
      newValues: { plan, amount: ea.price, provider, provider_payment_id: providerPaymentId },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Simulasi checkout URL (diganti dengan integrasi provider sebenarnya)
    const checkoutUrl = `${process.env.FRONTEND_URL}/payment/checkout/${payment.id}`;

    return res.json({
      payment_id: payment.id,
      invoice_number: invoiceNumber,
      provider_payment_id: providerPaymentId,
      checkout_url: checkoutUrl,
      status: 'pending',
      amount,
      currency: serverCurrency,
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal membuat checkout' });
  }
}

export async function handleWebhook(req: Request, res: Response) {
  const { provider } = req.params;
  const rawBody = (req as any).rawBody || JSON.stringify(req.body);
  const payload = req.body;

  try {
    // Verifikasi signature webhook sesuai provider
    let verification: WebhookVerificationResult;

    if (provider === 'stripe') {
      const stripeSignature = req.headers['stripe-signature'] as string | undefined;
      const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
      verification = verifyStripeWebhook(rawBody, stripeSignature, stripeWebhookSecret);
    } else if (provider === 'midtrans') {
      const midtransSignature = req.headers['x-signature'] as string | undefined;
      const callbackKey = process.env.MIDTRANS_CALLBACK_KEY;
      verification = verifyMidtransWebhook(rawBody, midtransSignature, callbackKey);
    } else if (provider === 'xendit') {
      const callbackToken = req.headers['x-callback-token'] as string | undefined;
      const webhookCallbackToken = process.env.XENDIT_WEBHOOK_CALLBACK_TOKEN;
      verification = verifyXenditWebhook(callbackToken, webhookCallbackToken);
    } else {
      verification = { valid: false, error: `Provider webhook ${provider} tidak didukung` };
    }

    if (!verification.valid) {
      console.warn(`Webhook verification failed for ${provider}:`, verification.error);
      return res.status(401).json({ error: 'Verifikasi webhook gagal' });
    }

    // Cek idempotency - sudah diproses webhook ini?
    const providerEventId = payload.id || payload.event_id || payload.transaction_id || payload.provider_payment_id;
    const { rows: existingRows } = await pool.query(
      'SELECT id FROM webhook_events WHERE provider = $1 AND provider_event_id = $2',
      [provider, providerEventId]
    );

    if (existingRows.length > 0) {
      // Webhook sudah diproses sebelumnya, return 200 untuk tidak mengulang
      return res.json({ received: true, message: 'Webhook already processed' });
    }

    // Status internal dari payload (Stripe: data.object.payment_status, dll.)
    const status = mapProviderStatus(provider, extractProviderStatus(provider, payload));

    // Kandidat provider_payment_id internal untuk mencocokkan ke baris
    // payments yang dibuat saat checkout. ID yang dibuat server (`pay_<uuid>`)
    // di-echo provider via field acuan (client_reference_id/order_id/reference_id).
    const candidates = extractProviderPaymentIds(provider, payload);
    const matchedPayment = await pool.query(
      `UPDATE payments
       SET status = $1,
           provider_payment_id = $2,
           webhook_payload = $3,
           paid_at = CASE WHEN $1 = 'paid' THEN NOW() ELSE paid_at END,
           updated_at = NOW()
       WHERE provider = $4 AND provider_payment_id = ANY($5::text[])
       RETURNING id, user_id, ea_id, status`,
      [status, verification.providerPaymentId ?? candidates[0], JSON.stringify(payload), provider, candidates.length ? candidates : [null]]
    );

    if (matchedPayment.rows.length === 0) {
      // Payment tidak ditemukan - record webhook sebagai failed (idempoten)
      await pool.query(
        `INSERT INTO webhook_events (provider, provider_event_id, provider_payment_id, status, payload)
         VALUES ($1, $2, $3, 'failed', $4)
         ON CONFLICT (provider, provider_event_id) DO NOTHING`,
        [provider, providerEventId, verification.providerPaymentId ?? candidates[0], JSON.stringify(payload)]
      );
      return res.status(404).json({ error: 'Payment not found' });
    }

    const payment = matchedPayment.rows[0];

    // Record webhook event untuk idempotency
    await pool.query(
      `INSERT INTO webhook_events (provider, provider_event_id, provider_payment_id, status, processed_at, payload)
       VALUES ($1, $2, $3, 'processed', NOW(), $4)
       ON CONFLICT (provider, provider_event_id) DO NOTHING`,
      [provider, providerEventId, verification.providerPaymentId ?? candidates[0], JSON.stringify(payload)]
    );

    // Jika pembayaran berhasil, aktifkan subscription dan terbitkan lisensi
    if (status === 'paid') {
      await activateSubscriptionAfterPayment(payment.id, payment.user_id, payment.ea_id);
    }

    await logAudit({
      userId: payment.user_id,
      action: 'webhook_received',
      entityType: 'payment',
      entityId: payment.id,
      newValues: { provider, providerPaymentId: verification.providerPaymentId ?? candidates[0], status, ea_id: payment.ea_id },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    }, { bestEffort: true });

    return res.json({ received: true });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
}

export async function getMyPayments(req: Request, res: Response) {
  const authReq = req as any;
  const userId = authReq.user?.id;

  try {
    const { rows } = await pool.query(
      `SELECT p.id, p.amount, p.currency, p.provider, p.status, p.invoice_number,
              p.created_at, p.paid_at
       FROM payments p
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC`,
      [userId]
    );
    return res.json({ payments: rows });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat pembayaran' });
  }
}

export async function getInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const authReq = req as any;
  const userId = authReq.user?.id;

  try {
    const { rows } = await pool.query(
      `SELECT p.*, u.email as user_email
       FROM payments p
       JOIN users u ON p.user_id = u.id
       WHERE p.id = $1 AND p.user_id = $2`,
      [id, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Invoice tidak ditemukan' });
    }

    return res.json({ invoice: rows[0] });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: 'Gagal memuat invoice' });
  }
}

function getPlanDuration(plan: string): number {
  const durations: Record<string, number> = {
    monthly: 30 * 24 * 60 * 60 * 1000,
    yearly: 365 * 24 * 60 * 60 * 1000,
    lifetime: 0,
  };
  return durations[plan] ?? 0;
}

async function activateSubscriptionAfterPayment(paymentId: string, userId: string, eaId: string): Promise<void> {
  // Mulai transaksi untuk memastikan konsistensi
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Dapatkan detail pembayaran untuk subscription info.
    // Join melalui subscriptions.payment_id (diset saat checkout) bukan
    // payments.subscription_id yang belum terpopulasi.
    const paymentResult = await client.query(
      `SELECT p.amount, s.plan
       FROM payments p
       JOIN subscriptions s ON s.payment_id = p.id
       WHERE p.id = $1`,
      [paymentId]
    );
    
    const plan = paymentResult.rows[0]?.plan || 'lifetime';

    // Aktifkan subscription
    const activated = await client.query(
      `UPDATE subscriptions
       SET status = 'active', starts_at = NOW(),
           ends_at = CASE
             WHEN $1 = 'lifetime' THEN NULL
             WHEN $1 = 'monthly' THEN NOW() + interval '30 days'
             WHEN $1 = 'yearly' THEN NOW() + interval '365 days'
           END,
           updated_at = NOW()
       WHERE payment_id = $2 AND user_id = $3
       RETURNING id`,
      [plan, paymentId, userId]
    );

    // Isi payments.subscription_id dengan id subscription hasil aktivasi
    // (FK payments.subscription_id -> subscriptions.id), bukan id payment.
    const activatedSubscriptionId = activated.rows[0]?.id;
    if (activatedSubscriptionId) {
      await client.query(
        `UPDATE payments
         SET subscription_id = COALESCE(subscription_id, $1)
         WHERE id = $2`,
        [activatedSubscriptionId, paymentId]
      );
    }

    // Terbitkan lisensi baru (idempoten - ON CONFLICT DO NOTHING)
    const licenseKey = generateLicenseKey();
    await client.query(
      `INSERT INTO licenses (user_id, ea_id, license_key, max_accounts, version)
       SELECT $1, $2, $3, 1, (SELECT version FROM eas WHERE id = $2)
       WHERE NOT EXISTS (SELECT 1 FROM licenses WHERE user_id = $1 AND ea_id = $2 AND is_active = true)
       ON CONFLICT (license_key) DO NOTHING`,
      [userId, eaId, licenseKey]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Generate license key acak menggunakan crypto.randomBytes (CSPRNG),
 * bukan Math.random (PRNG tidak aman untuk kunci lisensi).
 */
function generateLicenseKey(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const randomBuffer = randomBytes(16);
  const segments: string[] = [];

  // Generate 4 segmenta dari 4 karakter, masing-masing diacak dari randomBytes
  for (let i = 0; i < 4; i++) {
    let segment = '';
    for (let j = 0; j < 4; j++) {
      const idx = randomBuffer[i * 4 + j] % chars.length;
      segment += chars.charAt(idx);
    }
    segments.push(segment);
  }

  return `EA-LIC-${segments.join('-')}`;
}