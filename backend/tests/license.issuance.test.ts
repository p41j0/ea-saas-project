import crypto from 'crypto';
import { handleWebhook } from '../src/controllers/payment.controller';
import { pool } from '../src/db';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

jest.mock('../src/utils/audit', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

const mockPool = pool as unknown as { query: jest.Mock; connect: jest.Mock };
const secret = 'whsec_issuance';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined,
    status(code: number) { res.statusCode = code; return res; },
    json(payload: unknown) { res.body = payload; return res; },
  };
  return res;
}

function makeReq(payload: Record<string, unknown>, rawBody: string) {
  const now = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', secret).update(`${now}.${rawBody}`).digest('hex');
  const req: any = {
    params: { provider: 'stripe' },
    headers: { 'stripe-signature': `t=${now},v1=${sig}` },
    body: payload,
    rawBody,
    ip: '127.0.0.1',
  };
  return req;
}

function makeTxClient() {
  return {
    query: jest.fn().mockResolvedValue({ rows: [{ plan: 'lifetime' }] }),
    release: jest.fn(),
  };
}

function paidPayload(ref: string) {
  return {
    id: 'evt_paid_' + ref,
    data: { object: { id: 'cs_' + ref, client_reference_id: ref, payment_status: 'paid' } },
  };
}

describe('license issuance after payment (P2-5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.STRIPE_WEBHOOK_SECRET = secret;
  });

  it('issues an active license when a paid webhook arrives', async () => {
    const payload = paidPayload('pay_internal_lic1');
    const raw = JSON.stringify(payload);

    const client = makeTxClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })               // BEGIN
      .mockResolvedValueOnce({ rows: [{ plan: 'lifetime' }] }) // SELECT payment+plan
      .mockResolvedValueOnce({ rows: [{ id: 'sub_1' }] })  // UPDATE subscriptions
      .mockResolvedValueOnce({ rows: [] })               // UPDATE payments.subscription_id
      .mockResolvedValueOnce({ rows: [] })               // INSERT licenses
      .mockResolvedValueOnce({ rows: [] });              // COMMIT
    mockPool.connect.mockResolvedValue(client);

    // handleWebhook: idempotency SELECT, UPDATE payments, INSERT webhook_events processed
    mockPool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'pay_1', user_id: 'u1', ea_id: 'ea_1', status: 'paid' }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = makeRes();
    await handleWebhook(makeReq(payload, raw), res);

    expect(res.statusCode).toBe(200);
    // INSERT licenses harus dieksekusi dalam transaksi, dengan ea_id di params.
    const licenseInsert = client.query.mock.calls.find((c) => /INSERT INTO licenses/.test(String(c[0])));
    expect(licenseInsert).toBeDefined();
    expect(String(licenseInsert[0])).toContain('INSERT INTO licenses');
    // params[1] adalah ea_id.
    expect(licenseInsert[1]).toContain('ea_1');
  });

  it('does NOT activate on a failed webhook (no license insert)', async () => {
    const payload = {
      id: 'evt_failed_1',
      data: { object: { id: 'cs_f', client_reference_id: 'pay_internal_fail', payment_status: 'failed' } },
    };
    const raw = JSON.stringify(payload);

    mockPool.query
      .mockResolvedValueOnce({ rows: [] })                       // idempotency
      .mockResolvedValueOnce({ rows: [{ id: 'pay_2', user_id: 'u1', ea_id: 'ea_1', status: 'failed' }] }) // UPDATE payments
      .mockResolvedValueOnce({ rows: [] });                      // INSERT webhook_events processed

    const res = makeRes();
    await handleWebhook(makeReq(payload, raw), res);

    expect(res.statusCode).toBe(200);
    // Transaksi aktivasi tidak boleh dipanggil untuk status failed.
    expect(mockPool.connect).not.toHaveBeenCalled();
  });

  it('is idempotent: duplicate paid event does not create a second license', async () => {
    const payload = paidPayload('pay_internal_dup');
    const raw = JSON.stringify(payload);

    // webhook_events sudah memuat event ini -> short-circuit.
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'wh_1' }] });

    const res = makeRes();
    await handleWebhook(makeReq(payload, raw), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.message).toContain('already processed');
    // Tidak ada UPDATE payments maupun transaksi aktivasi.
    expect(mockPool.connect).not.toHaveBeenCalled();
    const updatePayments = mockPool.query.mock.calls.find((c) => /UPDATE payments/.test(String(c[0])));
    expect(updatePayments).toBeUndefined();
  });
});
