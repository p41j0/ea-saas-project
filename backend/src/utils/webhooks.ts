import crypto from 'crypto';

/**
 * Interface untuk hasil verifikasi webhook.
 */
export interface WebhookVerificationResult {
  /** True jika signature valid. */
  valid: boolean;
  /** Alasan pembatalan jika tidak valid. */
  error?: string;
  /** ID unik untuk deduplikasi webhook (provider_payment_id). */
  providerPaymentId?: string;
}

/**
 * Tolerance waktu untuk verifikasi timestamp webhook (dalam menit).
 * Stripe merekomendasikan 5 menit sebagai batas maksimal perbedaan.
 */
const TIMESTAMP_TOLERANCE_MINUTES = 5;

/**
 * Perbandingan konstanta-waktu yang aman terhadap panjang berbeda.
 * timingSafeEqual melempar jika panjang buffer berbeda, sehingga panjang
 * dicek terlebih dahulu. Representasi hex dinormalisasi ke lowercase sebelum
 * dibandingkan agar case tidak mempengaruhi hasil.
 */
function constantTimeHexEqual(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) {
    return false;
  }
  const aBuf = Buffer.from(a.toLowerCase(), 'hex');
  const bBuf = Buffer.from(b.toLowerCase(), 'hex');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Perbandingan konstanta-waktu untuk string mentah (token) dengan cek panjang.
 */
function constantTimeEqual(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) {
    return false;
  }
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Verifikasi signature webhook Stripe menggunakan HMAC-SHA256.
 * 
 * Cara kerja:
 * 1. Ambil header Stripe-Signature (berisi timestamp dan signatures)
 * 2. Bangun string yang akan di-hash: "timestamp.payload"
 * 3. Bandingkan signature dengan HMAC-SHA256 dari webhook secret
 * 
 * @param body - Raw request body (string)
 * @param stripeSignature - Nilai header Stripe-Signature
 * @param webhookSecret - Secret webhook dari Stripe Dashboard
 * @returns WebhookVerificationResult
 */
export function verifyStripeWebhook(
  body: string,
  stripeSignature: string | undefined,
  webhookSecret: string | undefined
): WebhookVerificationResult {
  if (!webhookSecret) {
    return { valid: false, error: 'STRIPE_WEBHOOK_SECRET tidak dikonfigurasi' };
  }

  if (!stripeSignature) {
    return { valid: false, error: 'Header Stripe-Signature tidak ditemukan' };
  }

  // Parse header: "t=1234567890,v1=abc123,v1=def456"
  const parts = stripeSignature.split(',');
  let timestamp = 0;
  let signature = '';

  for (const part of parts) {
    if (part.startsWith('t=')) {
      timestamp = parseInt(part.slice(2), 10);
    }
    if (part.startsWith('v1=')) {
      signature = part.slice(3);
      break; // Ambil signature pertama
    }
  }

  if (!timestamp || !signature) {
    return { valid: false, error: 'Format Stripe-Signature tidak valid' };
  }

  // Cek timestamp (prevent replay attacks)
  const now = Math.floor(Date.now() / 1000);
  const difference = Math.abs(now - timestamp);
  if (difference > TIMESTAMP_TOLERANCE_MINUTES * 60) {
    return { valid: false, error: 'Timestamp webhook melebihi tolerance' };
  }

  // Bangun payload yang akan dihash
  const signedPayload = `${timestamp}.${body}`;
  
  // Hitung HMAC-SHA256
  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload)
    .digest('hex');

  // Bandingkan dengan timing-safe comparison (hex ternormalisasi)
  if (constantTimeHexEqual(signature, expectedSignature)) {
    const providerPaymentId = extractStripePaymentId(body);
    return { valid: true, providerPaymentId };
  }

  return { valid: false, error: 'Signature tidak cocok' };
}

/**
 * Verifikasi signature webhook Midtrans menggunakan MD5.
 * 
 * Cara kerja:
 *1. Bangun string: orderId + status + grossAmount + callbackKey
 *2. Hitung MD5 dari string tersebut
 *3. Bandingkan dengan header X-signature
 * 
 * @param body - Raw request body (JSON string)
 * @param midtransSignature - Nilai header X-signature
 * @param callbackKey - Callback key dari Midtrans Dashboard
 * @returns WebhookVerificationResult
 */
export function verifyMidtransWebhook(
  body: string,
  midtransSignature: string | undefined,
  callbackKey: string | undefined
): WebhookVerificationResult {
  if (!callbackKey) {
    return { valid: false, error: 'MIDTRANS_CALLBACK_KEY tidak dikonfigurasi' };
  }

  if (!midtransSignature) {
    return { valid: false, error: 'Header X-signature tidak ditemukan' };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body);
  } catch {
    return { valid: false, error: 'Body bukan JSON yang valid' };
  }

  // Midtrans menggunakan: orderId + status + grossAmount + callbackKey
  const orderId = payload.order_id || payload.transaction_id || '';
  const status = payload.transaction_status || '';
  const grossAmount = payload.gross_amount || '';

  const stringToHash = `${orderId}${status}${grossAmount}${callbackKey}`;
  const expectedSignature = crypto.createHash('md5').update(stringToHash).digest('hex');

  if (constantTimeHexEqual(midtransSignature, expectedSignature)) {
    const providerPaymentId = extractMidtransPaymentId(payload);
    return { valid: true, providerPaymentId };
  }

  return { valid: false, error: 'Signature MD5 tidak cocok' };
}

/**
 * Verifikasi signature webhook Xendit menggunakan X-Callback-Token.
 * 
 * Cara kerja:
 * Xendit tidak menggunakan HMAC melainkan token token yang dikonfigurasi.
 * Header X-Callback-Token harus cocok dengan WEBHOOK_CALLBACK_TOKEN di env.
 * 
 * @param callbackToken - Nilai header X-Callback-Token
 * @param webhookCallbackToken - Token yang dikonfigurasi di dashboard Xendit
 * @returns WebhookVerificationResult
 */
export function verifyXenditWebhook(
  callbackToken: string | undefined,
  webhookCallbackToken: string | undefined
): WebhookVerificationResult {
  if (!webhookCallbackToken) {
    return { valid: false, error: 'XENDIT_WEBHOOK_CALLBACK_TOKEN tidak dikonfigurasi' };
  }

  if (!callbackToken) {
    return { valid: false, error: 'Header X-Callback-Token tidak ditemukan' };
  }

  if (constantTimeEqual(callbackToken, webhookCallbackToken)) {
    return { valid: true, providerPaymentId: undefined };
  }

  return { valid: false, error: 'Callback token tidak cocok' };
}

/**
 * Ekstrak payment ID dari payload Stripe.
 */
function extractStripePaymentId(body: string): string | undefined {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body);
  } catch {
    return undefined;
  }
  return (payload.data as Record<string, unknown>)?.id as string | undefined;
}

/**
 * Ekstrak payment ID dari payload Midtrans.
 */
function extractMidtransPaymentId(payload: Record<string, unknown>): string | undefined {
  return (payload.order_id as string) || (payload.transaction_id as string);
}

/**
 * Mapper untuk mengonversi status provider ke status internal.
 */
export function mapProviderStatus(provider: string, status: string): string {
  const mappings: Record<string, Record<string, string>> = {
    stripe: { succeeded: 'paid', failed: 'failed', pending: 'pending' },
    midtrans: { capture: 'paid', deny: 'failed', pending: 'pending' },
    xendit: { PAID: 'paid', FAILED: 'failed', PENDING: 'pending' },
  };
  return mappings[provider]?.[status] ?? 'failed';
}