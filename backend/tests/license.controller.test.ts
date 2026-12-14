import crypto from 'crypto';
import { validateLicense } from '../src/controllers/license.controller';
import { pool } from '../src/db';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

jest.mock('../src/utils/audit', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

const mockPool = pool as unknown as { query: jest.Mock; connect: jest.Mock };

function makeRes() {
  const res: any = { statusCode: 200, body: undefined,
    status(code: number) { res.statusCode = code; return res; },
    json(payload: unknown) { res.body = payload; return res; },
  };
  return res;
}

function makeReq(body: any, headers: Record<string, string> = {}) {
  const req: any = { body, headers, ip: '127.0.0.1', get: (h: string) => headers[h], header: (h: string) => headers[h] };
  return req;
}

function makeTxClient() {
  return {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  };
}

const lic = {
  id: 'lic_1', license_key: 'EA-LIC-AAAA-BBBB-CCCC-DDDD', user_id: 'u1',
  ea_id: 'ea_1', max_accounts: 1, expires_at: null, is_active: true,
  revoked_at: null, revoked_reason: null,
};

const DEFAULT_HMAC = process.env.LICENSE_HMAC_SECRET;
const hmacSecret = 'test_license_hmac';

describe('validateLicense (P1-5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.LICENSE_HMAC_SECRET;
  });

  afterAll(() => {
    if (DEFAULT_HMAC) process.env.LICENSE_HMAC_SECRET = DEFAULT_HMAC;
    else delete process.env.LICENSE_HMAC_SECRET;
  });

  it('rejects when ea_id does not match the license (403)', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [lic] });
    const res = makeRes();
    await validateLicense(makeReq({ license_key: lic.license_key, account_number: '123', ea_id: 'ea_WRONG' }), res);
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('EA tidak sesuai');
    expect(mockPool.connect).not.toHaveBeenCalled();
  });

  it('binds account and returns success when below max_accounts', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [lic] }); // select license
    const client = makeTxClient();
    // BEGIN, SELECT FOR UPDATE, SELECT accounts, COMMIT
    client.query
      .mockResolvedValueOnce({ rows: [] })               // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 'lic_1', max_accounts: 1 }] }) // FOR UPDATE
      .mockResolvedValueOnce({ rows: [] })               // accounts (none yet)
      .mockResolvedValueOnce({ rows: [] })               // INSERT
      .mockResolvedValueOnce({ rows: [] })               // UPDATE last_validated
      .mockResolvedValueOnce({ rows: [] });              // COMMIT
    mockPool.connect.mockResolvedValueOnce(client);

    const res = makeRes();
    await validateLicense(makeReq({ license_key: lic.license_key, account_number: '123', ea_id: 'ea_1' }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('rejects binding when max_accounts is already reached (403)', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [lic] }); // select license
    const client = makeTxClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })               // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 'lic_1', max_accounts: 1 }] }) // FOR UPDATE
      .mockResolvedValueOnce({ rows: [{ account_number: '999' }] }) // already bound 1 account
      .mockResolvedValueOnce({ rows: [] });              // ROLLBACK
    mockPool.connect.mockResolvedValueOnce(client);

    const res = makeRes();
    await validateLicense(makeReq({ license_key: lic.license_key, account_number: '123' }), res);
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('batas maksimal');
  });

  it('rejects invalid HMAC signature when LICENSE_HMAC_SECRET is configured (403)', async () => {
    process.env.LICENSE_HMAC_SECRET = hmacSecret;
    mockPool.query.mockResolvedValueOnce({ rows: [lic] });
    const res = makeRes();
    await validateLicense(
      makeReq({ license_key: lic.license_key, account_number: '123', ea_id: 'ea_1' }, { 'x-license-signature': 'bogus' }),
      res
    );
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toContain('Tanda tangan');
    expect(mockPool.connect).not.toHaveBeenCalled();
  });

  it('accepts valid HMAC signature when LICENSE_HMAC_SECRET is configured', async () => {
    process.env.LICENSE_HMAC_SECRET = hmacSecret;
    const expected = crypto
      .createHmac('sha256', `${hmacSecret}:${lic.ea_id}`)
      .update(`${lic.license_key}|123`)
      .digest('hex');

    mockPool.query.mockResolvedValueOnce({ rows: [lic] }); // select license
    const client = makeTxClient();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'lic_1', max_accounts: 1 }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    mockPool.connect.mockResolvedValueOnce(client);

    const res = makeRes();
    await validateLicense(
      makeReq({ license_key: lic.license_key, account_number: '123', ea_id: 'ea_1' }, { 'x-license-signature': expected }),
      res
    );
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
