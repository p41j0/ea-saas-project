import { trackReferralClick } from '../src/controllers/broker.controller';
import { pool } from '../src/db';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

const mockPool = pool as unknown as { query: jest.Mock };

function makeRes() {
  const res: any = { statusCode: 200, body: undefined,
    status(code: number) { res.statusCode = code; return res; },
    json(payload: unknown) { res.body = payload; return res; },
  };
  return res;
}

function makeReq(id: string) {
  return { params: { id }, ip: '127.0.0.1', get: () => null } as any;
}

describe('trackReferralClick (P1-8 single query)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('records click and returns referral_url in one round-trip', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [{ referral_url: 'https://broker.example/go?ref=x' }] });
    const res = makeRes();
    await trackReferralClick(makeReq('broker_1'), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.redirect_url).toBe('https://broker.example/go?ref=x');
    // Hanya satu query yang dijalankan.
    expect(mockPool.query).toHaveBeenCalledTimes(1);
  });

  it('returns 404 when broker does not exist (FK violation)', async () => {
    const err = new Error('fk violation') as any;
    err.code = '23503';
    mockPool.query.mockRejectedValueOnce(err);
    const res = makeRes();
    await trackReferralClick(makeReq('broker_missing'), res);
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toContain('Broker tidak ditemukan');
  });
});
