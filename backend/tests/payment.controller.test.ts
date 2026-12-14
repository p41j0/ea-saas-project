import { Request, Response } from 'express';
import crypto from 'crypto';
import { handleWebhook } from '../src/controllers/payment.controller';
import { pool } from '../src/db';

// Mock koneksi DB: tidak membuka koneksi Postgres asli saat tes.
jest.mock('../src/db', () => ({
  pool: {
    query: jest.fn(),
    connect: jest.fn(),
  },
}));

// Mock logAudit supaya audit tidak menulis ke DB asli.
jest.mock('../src/utils/audit', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

const mockPool = pool as unknown as { query: jest.Mock; connect: jest.Mock };

// Klien transaksi tiruan untuk activateSubscriptionAfterPayment (pool.connect()).
function makeTxClient() {
  return {
    query: jest.fn().mockResolvedValue({ rows: [{ plan: 'monthly' }] }),
    release: jest.fn(),
  };
}

function makeRes(): Response & { statusCode: number; body: unknown } {
  const res: any = {
    statusCode: 200,
    body: undefined,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      return res;
    },
  };
  return res as Response & { statusCode: number; body: unknown };
}

function makeReq(overrides: Partial<Request> = {}): Request {
  return { headers: {}, body: {}, params: {}, ...overrides } as Request;
}

function stripeSignature(secret: string, body: string): string {
  const now = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${now}.${body}`).digest('hex');
  return `t=${now},v1=${sig}`;
}

describe('handleWebhook (P0-3 behavioral)', () => {
  const secret = 'whsec_test_secret';

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    // Default: pool.connect() mengembalikan klien transaksi yang lulus.
    mockPool.connect.mockResolvedValue(makeTxClient());
  });

  it('marks Stripe payment as paid when client_reference_id matches the checkout row', async () => {
    const payload = {
      id: 'evt_success_1',
      data: {
        object: {
          id: 'cs_test_session',
          client_reference_id: 'pay_internal_123',
          payment_status: 'paid',
        },
      },
    };
    const bodyStr = JSON.stringify(payload);

    // 1) idempotency (SELECT webhook_events) -> belum diproses
    mockPool.query.mockResolvedValueOnce({ rows: [] });
    // 2) UPDATE payments -> cocok lewat client_reference_id
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'pay_1', user_id: 'user_1', ea_id: 'ea_1', status: 'paid' }] });
    // 3) INSERT webhook_events processed
    mockPool.query.mockResolvedValueOnce({ rows: [] });

    const req = makeReq({
      params: { provider: 'stripe' },
      headers: { 'stripe-signature': stripeSignature(secret, bodyStr) },
      body: payload,
    }) as Request & { rawBody: string };
    req.rawBody = bodyStr;

    const res = makeRes();
    await handleWebhook(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ received: true });

    // UPDATE payments harus memetakan status ke 'paid' dan menulis provider id.
    const updateCall = mockPool.query.mock.calls.find((c) => /UPDATE payments/.test(String(c[0])));
    expect(updateCall).toBeDefined();
    expect(updateCall[1]).toContain('paid');
    expect(updateCall[1]).toContain('cs_test_session');
  });

  it('returns 404 and records failed webhook when no payment matches', async () => {
    const payload = {
      id: 'evt_unknown_1',
      data: { object: { id: 'pi_unknown', client_reference_id: 'pay_does_not_exist', payment_status: 'paid' } },
    };
    const bodyStr = JSON.stringify(payload);

    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // idempotency
      .mockResolvedValueOnce({ rows: [] }); // UPDATE payments -> no match

    const req = makeReq({
      params: { provider: 'stripe' },
      headers: { 'stripe-signature': stripeSignature(secret, bodyStr) },
      body: payload,
    }) as Request & { rawBody: string };
    req.rawBody = bodyStr;

    const res = makeRes();
    await handleWebhook(req, res);

    expect(res.statusCode).toBe(404);
    const failedInsert = mockPool.query.mock.calls.find(
      (c) => /webhook_events/.test(String(c[0])) && String(c[0]).includes("'failed'")
    );
    expect(failedInsert).toBeDefined();
  });

  it('returns 200 idempotently when the same provider_event_id was already processed', async () => {
    const payload = { id: 'evt_dup_1', data: { object: { client_reference_id: 'pay_internal_9' } } };
    const bodyStr = JSON.stringify(payload);

    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'wh_1' }] }); // already processed

    const req = makeReq({
      params: { provider: 'stripe' },
      headers: { 'stripe-signature': stripeSignature(secret, bodyStr) },
      body: payload,
    }) as Request & { rawBody: string };
    req.rawBody = bodyStr;

    const res = makeRes();
    await handleWebhook(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ received: true, message: 'Webhook already processed' });
  });

  it('returns 401 when signature is invalid', async () => {
    const payload = { id: 'evt_bad_1', data: { object: { client_reference_id: 'pay_internal_1' } } };

    const req = makeReq({
      params: { provider: 'stripe' },
      headers: { 'stripe-signature': 't=0,v1=deadbeef' },
      body: payload,
    }) as Request & { rawBody: string };
    req.rawBody = JSON.stringify(payload);

    const res = makeRes();
    await handleWebhook(req, res);

    expect(res.statusCode).toBe(401);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  it('records webhook_events.status=processed for a successful webhook', async () => {
    const payload = {
      id: 'evt_processed_1',
      data: { object: { id: 'cs_x', client_reference_id: 'pay_internal_555', payment_status: 'paid' } },
    };
    const bodyStr = JSON.stringify(payload);

    mockPool.query
      .mockResolvedValueOnce({ rows: [] }) // idempotency
      .mockResolvedValueOnce({ rows: [{ id: 'pay_2', user_id: 'u', ea_id: 'e', status: 'paid' }] }) // UPDATE
      .mockResolvedValueOnce({ rows: [] }); // INSERT processed webhook_events

    const req = makeReq({
      params: { provider: 'stripe' },
      headers: { 'stripe-signature': stripeSignature(secret, bodyStr) },
      body: payload,
    }) as Request & { rawBody: string };
    req.rawBody = bodyStr;

    const res = makeRes();
    await handleWebhook(req, res);

    const processedInsert = mockPool.query.mock.calls.find(
      (c) => /webhook_events/.test(String(c[0])) && String(c[0]).includes("'processed'")
    );
    expect(processedInsert).toBeDefined();
    expect(processedInsert[1]).toContain('evt_processed_1');
  });
});
