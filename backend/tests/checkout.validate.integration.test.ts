import crypto from 'crypto';
import { createCheckout, handleWebhook } from '../src/controllers/payment.controller';
import { validateLicense } from '../src/controllers/license.controller';
import { pool } from '../src/db';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

jest.mock('../src/utils/audit', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

const mockPool = pool as unknown as { query: jest.Mock; connect: jest.Mock };
const secret = 'whsec_e2e';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined,
    status(code: number) { res.statusCode = code; return res; },
    json(payload: unknown) { res.body = payload; return res; },
  };
  return res;
}

function makeTxClient() {
  return {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  };
}

describe('P2-6 end-to-end: checkout -> paid -> license -> validate -> bind', () => {
  const userId = 'user_e2e';
  const eaId = 'ea_1';
  const eaVersion = '2.0.0';

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    delete process.env.LICENSE_HMAC_SECRET;
  });

  it('full happy path issues a license and lets the buyer bind an account', async () => {
    // ---- 1. createCheckout ----
    // SELECT ea exists
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: eaId, price: 99, currency: 'USD' }] });
    // INSERT payments
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'pay_e2e' }] });
    // UPDATE invoice_number
    mockPool.query.mockResolvedValueOnce({ rows: [] });
    // INSERT subscriptions
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'sub_e2e' }] });
    // UPDATE payments.subscription_id
    mockPool.query.mockResolvedValueOnce({ rows: [] });

    const checkoutRes = makeRes();
    await createCheckout(
      { body: { ea_id: eaId, plan: 'lifetime', currency: 'USD', provider: 'stripe' }, user: { id: userId }, headers: {}, ip: '127.0.0.1' } as any,
      checkoutRes
    );
    expect(checkoutRes.statusCode).toBe(200);
    expect(checkoutRes.body.payment_id).toBe('pay_e2e');
    const ref = checkoutRes.body.provider_payment_id; // pay_<uuid> internal

    // ---- 2. handleWebhook paid ----
    const payload = {
      id: 'evt_e2e',
      data: { object: { id: 'cs_e2e', client_reference_id: ref, payment_status: 'paid' } },
    };
    const raw = JSON.stringify(payload);
    const now = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', secret).update(`${now}.${raw}`).digest('hex');

    // idempotency SELECT
    mockPool.query.mockResolvedValueOnce({ rows: [] });
    // UPDATE payments -> paid
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'pay_e2e', user_id: userId, ea_id: eaId, status: 'paid' }] });
    // INSERT webhook_events processed
    mockPool.query.mockResolvedValueOnce({ rows: [] });

    const client = makeTxClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })                      // BEGIN
      .mockResolvedValueOnce({ rows: [{ plan: 'lifetime' }] })  // SELECT payment+plan
      .mockResolvedValueOnce({ rows: [{ id: 'sub_e2e' }] })     // UPDATE subscriptions
      .mockResolvedValueOnce({ rows: [] })                      // UPDATE payments.subscription_id
      .mockResolvedValueOnce({ rows: [] })                      // INSERT licenses
      .mockResolvedValueOnce({ rows: [] });                     // COMMIT
    mockPool.connect.mockResolvedValue(client);

    const webhookRes = makeRes();
    await handleWebhook(
      { params: { provider: 'stripe' }, headers: { 'stripe-signature': `t=${now},v1=${sig}` }, body: payload, rawBody: raw } as any,
      webhookRes
    );
    expect(webhookRes.statusCode).toBe(200);

    const licenseInsert = client.query.mock.calls.find((c) => /INSERT INTO licenses/.test(String(c[0])));
    expect(licenseInsert).toBeDefined();

    // ---- 3. validateLicense + bind account ----
    // SELECT license by key
    mockPool.query.mockResolvedValueOnce({
      rows: [{ id: 'lic_e2e', license_key: 'EA-LIC-XXXX', user_id: userId, ea_id: eaId,
               max_accounts: 1, expires_at: null, is_active: true, revoked_at: null }],
    });
    const client2 = makeTxClient();
    client2.query
      .mockResolvedValueOnce({ rows: [] })                            // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 'lic_e2e', max_accounts: 1 }] }) // FOR UPDATE
      .mockResolvedValueOnce({ rows: [] })                            // SELECT accounts (none)
      .mockResolvedValueOnce({ rows: [] })                            // INSERT account
      .mockResolvedValueOnce({ rows: [] })                            // UPDATE last_validated
      .mockResolvedValueOnce({ rows: [] });                           // COMMIT
    mockPool.connect.mockResolvedValue(client2);

    const validateRes = makeRes();
    await validateLicense(
      { body: { license_key: 'EA-LIC-XXXX', account_number: '12345678', ea_id: eaId }, ip: '127.0.0.1', headers: {} } as any,
      validateRes
    );
    expect(validateRes.statusCode).toBe(200);
    expect(validateRes.body.success).toBe(true);
    expect(validateRes.body.bound_accounts).toContain('12345678');
  });

  it('rejects validate when ea_id does not match the issued license', async () => {
    mockPool.query.mockResolvedValueOnce({
      rows: [{ id: 'lic_e2e', license_key: 'EA-LIC-XXXX', user_id: userId, ea_id: eaId,
               max_accounts: 1, expires_at: null, is_active: true, revoked_at: null }],
    });
    const validateRes = makeRes();
    await validateLicense(
      { body: { license_key: 'EA-LIC-XXXX', account_number: '1', ea_id: 'ea_WRONG' }, ip: '127.0.0.1', headers: {} } as any,
      validateRes
    );
    expect(validateRes.statusCode).toBe(403);
    expect(validateRes.body.message).toContain('EA tidak sesuai');
    expect(mockPool.connect).not.toHaveBeenCalled();
  });
});
