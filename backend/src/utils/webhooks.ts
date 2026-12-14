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
  /** Identifikasi pembayaran yang di-echo provider (mis. client_reference_id). */
  referenceIds?: string[];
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
    return { valid: true, providerPaymentId, referenceIds: extractStripeReferenceIds(body) };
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
 * Ekstrak payment ID dari payload Stripe. Untuk event
 * `checkout.session.completed`, id sesi ada di `data.object.id`; fallback
 * ke `data.id` untuk event lain.
 */
function extractStripePaymentId(body: string): string | undefined {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body);
  } catch {
    return undefined;
  }
  const data = payload.data as Record<string, unknown> | undefined;
  const object = data?.object as Record<string, unknown> | undefined;
  return (object?.id as string) || (data?.id as string);
}

/**
 * Ekstrak identifikasi yang di-echo provider yang bisa kita jadikan acuan
 * kembali ke pembayaran internal kita. Untuk Stripe, nilai ini adalah
 * `client_reference_id` yang kita set saat checkout.
 */
function extractStripeReferenceIds(body: string): string[] {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body);
  } catch {
    return [];
  }
  const object = payload.data as Record<string, unknown> | undefined;
  const refs: string[] = [];
  const clientReferenceId = (object?.object as Record<string, unknown> | undefined)?.client_reference_id;
  if (clientReferenceId) refs.push(String(clientReferenceId));
  if (payload.client_reference_id) refs.push(String(payload.client_reference_id));
  return refs;
}

/**
 * Ekstrak payment ID dari payload Midtrans.
 */
function extractMidtransPaymentId(payload: Record<string, unknown>): string | undefined {
  return (payload.order_id as string) || (payload.transaction_id as string);
}

/**
 * Bangun daftar kandidat `provider_payment_id` internal yang dipakai untuk
 * mencocokkan webhook ke baris `payments` yang dibuat saat checkout.
 *
 * Identitas yang dibuat server saat checkout (`pay_<uuid>`) tidak sama dengan
 * ID milik provider (mis. Stripe `evt_...`/`pi_...`). Provider yang mendukung
 * meng-echo nilai kita kembali via field acuan:
 *   - Stripe    -> `client_reference_id` (di object event)
 *   - Midtrans  -> `order_id`
 *   - Xendit    -> `reference_id`
 */
export function extractProviderPaymentIds(provider: string, payload: Record<string, unknown>): string[] {
  const candidates: string[] = [];
  const object = (payload.data as Record<string, unknown> | undefined)?.object as Record<string, unknown> | undefined;

  if (provider === 'stripe') {
    const crf = object?.client_reference_id ?? payload.client_reference_id;
    if (crf) candidates.push(String(crf));
    // fallback: id event/payment intent dari provider
    if (object?.id) candidates.push(String(object.id));
  } else if (provider === 'midtrans') {
    if (payload.order_id) candidates.push(String(payload.order_id));
    if (payload.transaction_id) candidates.push(String(payload.transaction_id));
  } else if (provider === 'xendit') {
    if (payload.reference_id) candidates.push(String(payload.reference_id));
    if (payload.payment_id) candidates.push(String(payload.payment_id));
    if (payload.id) candidates.push(String(payload.id));
  }

  // Selalu sertakan id mentah sebagai fallback untuk payload tanpa struktur di atas.
  if (payload.provider_payment_id) candidates.push(String(payload.provider_payment_id));
  return candidates;
}

/**
 * Ekstrak status pembayaran dari payload per provider.
 * Stripe menaruh status pada `data.object.payment_status`; Midtrans pada
 * `transaction_status`; Xendit pada `status`.
 */
export function extractProviderStatus(provider: string, payload: Record<string, unknown>): string {
  if (provider === 'stripe') {
    const object = (payload.data as Record<string, unknown> | undefined)?.object as Record<string, unknown> | undefined;
    return String(object?.payment_status ?? payload.payment_status ?? '');
  }
  if (provider === 'midtrans') {
    return String(payload.transaction_status ?? '');
  }
  if (provider === 'xendit') {
    return String(payload.status ?? '');
  }
  return '';
}

/**
 * Mapper untuk mengonversi status provider ke status internal.
 * Nilai status sudah diekstrak per-provider (lihat extractProviderStatus),
 * jadi mapper ini hanya memetakan nilai mentah ke enum internal.
 */
export function mapProviderStatus(provider: string, status: string): string {
  const mappings: Record<string, Record<string, string>> = {
    stripe: { paid: 'paid', succeeded: 'paid', requires_payment_method: 'pending', pending: 'pending', failed: 'failed', canceled: 'failed', refunded: 'refunded' },
    midtrans: { capture: 'paid', settlement: 'paid', success: 'paid', pending: 'pending', deny: 'failed', cancel: 'failed', expire: 'failed', failure: 'failed' },
    xendit: { PAID: 'paid', COMPLETED: 'paid', SUCCEEDED: 'paid', PENDING: 'pending', FAILED: 'failed', EXPIRED: 'failed', VOIDED: 'failed' },
  };
  return mappings[provider]?.[status] ?? 'failed';
}