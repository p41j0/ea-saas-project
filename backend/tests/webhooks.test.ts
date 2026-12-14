import crypto from 'crypto';
import {
  verifyStripeWebhook,
  verifyMidtransWebhook,
  verifyXenditWebhook,
  extractProviderPaymentIds,
  extractProviderStatus,
  mapProviderStatus,
} from '../src/utils/webhooks';

describe('webhooks utils', () => {
  describe('verifyStripeWebhook', () => {
    const secret = 'whsec_test_secret';
    const body = JSON.stringify({
      id: 'evt_test_1',
      data: {
        object: {
          id: 'cs_test_session',
          client_reference_id: 'pay_internal_123',
          payment_status: 'paid',
        },
      },
    });

    function buildSignature(payload: string, ts: number): string {
      const sig = crypto
        .createHmac('sha256', secret)
        .update(`${ts}.${payload}`)
        .digest('hex');
      return `t=${ts},v1=${sig}`;
    }

    it('accepts a valid signature and returns provider + reference ids', () => {
      const now = Math.floor(Date.now() / 1000);
      const result = verifyStripeWebhook(body, buildSignature(body, now), secret);
      expect(result.valid).toBe(true);
      expect(result.providerPaymentId).toBe('cs_test_session');
      expect(result.referenceIds).toContain('pay_internal_123');
    });

    it('rejects a signature that differs by one character', () => {
      const now = Math.floor(Date.now() / 1000);
      const good = buildSignature(body, now);
      const mutated = good.slice(0, -1) + (good.endsWith('0') ? '1' : '0');
      const result = verifyStripeWebhook(body, mutated, secret);
      expect(result.valid).toBe(false);
    });

    it('rejects when body length differs (different payload)', () => {
      const now = Math.floor(Date.now() / 1000);
      const sig = buildSignature(body, now);
      const result = verifyStripeWebhook(body + 'x', sig, secret);
      expect(result.valid).toBe(false);
    });

    it('rejects when secret is missing', () => {
      const now = Math.floor(Date.now() / 1000);
      const result = verifyStripeWebhook(body, buildSignature(body, now), undefined);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('STRIPE_WEBHOOK_SECRET');
    });
  });

  describe('verifyMidtransWebhook', () => {
    const key = 'midtrans_callback_key';
    const body = JSON.stringify({
      order_id: 'pay_internal_456',
      transaction_status: 'capture',
      gross_amount: '99000',
    });

    it('accepts a valid MD5 signature', () => {
      const orderId = 'pay_internal_456';
      const status = 'capture';
      const grossAmount = '99000';
      const expected = crypto.createHash('md5').update(`${orderId}${status}${grossAmount}${key}`).digest('hex');
      const result = verifyMidtransWebhook(body, expected, key);
      expect(result.valid).toBe(true);
      expect(result.providerPaymentId).toBe('pay_internal_456');
    });

    it('rejects a mismatched signature', () => {
      const result = verifyMidtransWebhook(body, 'deadbeef', key);
      expect(result.valid).toBe(false);
    });

    it('rejects invalid JSON body', () => {
      const result = verifyMidtransWebhook('{not json', 'abc', key);
      expect(result.valid).toBe(false);
    });
  });

  describe('verifyXenditWebhook', () => {
    const token = 'xendit_callback_token';

    it('accepts a matching callback token', () => {
      const result = verifyXenditWebhook(token, token);
      expect(result.valid).toBe(true);
    });

    it('rejects a different-length token', () => {
      const result = verifyXenditWebhook(token, token + 'x');
      expect(result.valid).toBe(false);
    });

    it('rejects a same-length but different token', () => {
      const other = 'xendit_callback_tok2';
      const result = verifyXenditWebhook(token, other);
      expect(result.valid).toBe(false);
    });
  });

  describe('extractProviderPaymentIds', () => {
    it('extracts Stripe client_reference_id', () => {
      const payload = { data: { object: { client_reference_id: 'pay_internal_1' } } };
      expect(extractProviderPaymentIds('stripe', payload)).toContain('pay_internal_1');
    });

    it('extracts Midtrans order_id', () => {
      const payload = { order_id: 'pay_internal_2', transaction_id: 'mt_123' };
      const ids = extractProviderPaymentIds('midtrans', payload);
      expect(ids).toContain('pay_internal_2');
      expect(ids).toContain('mt_123');
    });

    it('extracts Xendit reference_id', () => {
      const payload = { reference_id: 'pay_internal_3', payment_id: 'xn_456' };
      const ids = extractProviderPaymentIds('xendit', payload);
      expect(ids).toContain('pay_internal_3');
      expect(ids).toContain('xn_456');
    });
  });

  describe('extractProviderStatus', () => {
    it('reads Stripe payment_status from data.object', () => {
      const payload = { data: { object: { payment_status: 'paid' } } };
      expect(extractProviderStatus('stripe', payload)).toBe('paid');
    });

    it('reads Midtrans transaction_status', () => {
      const payload = { transaction_status: 'settlement' };
      expect(extractProviderStatus('midtrans', payload)).toBe('settlement');
    });

    it('reads Xendit status', () => {
      const payload = { status: 'PAID' };
      expect(extractProviderStatus('xendit', payload)).toBe('PAID');
    });
  });

  describe('mapProviderStatus', () => {
    it('maps Stripe paid to internal paid', () => {
      expect(mapProviderStatus('stripe', 'paid')).toBe('paid');
    });

    it('maps Midtrans settlement to internal paid', () => {
      expect(mapProviderStatus('midtrans', 'settlement')).toBe('paid');
    });

    it('maps Xendit PAID to internal paid', () => {
      expect(mapProviderStatus('xendit', 'PAID')).toBe('paid');
    });

    it('defaults unknown status to failed', () => {
      expect(mapProviderStatus('stripe', 'bogus')).toBe('failed');
    });
  });
});
