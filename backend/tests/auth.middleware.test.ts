import jwt from 'jsonwebtoken';
import { authenticateJWT, generateAccessToken } from '../src/middleware/auth';
import { pool } from '../src/db';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

const mockPool = pool as unknown as { query: jest.Mock };
const JWT_SECRET = 'test_jwt_secret';
const DEFAULT_EXPIRES = process.env.JWT_EXPIRES_IN;
process.env.JWT_EXPIRES_IN = '7d';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined,
    status(code: number) { res.statusCode = code; return res; },
    json(payload: unknown) { res.body = payload; return res; },
  };
  return res;
}

function makeReq(token?: string) {
  return { headers: token ? { authorization: `Bearer ${token}` } : {}, cookies: {} } as any;
}

describe('authenticateJWT (P1-4 is_active check)', () => {
  beforeEach(() => jest.clearAllMocks());

  afterAll(() => {
    if (DEFAULT_EXPIRES) process.env.JWT_EXPIRES_IN = DEFAULT_EXPIRES;
    else delete process.env.JWT_EXPIRES_IN;
  });

  it('grants access to an active user with a valid token', async () => {
    const token = generateAccessToken({ id: 'user_1', email: 'a@x.com', role: 'user' });
    mockPool.query.mockResolvedValueOnce({ rows: [{ is_active: true }] });
    const next = jest.fn();
    const req: any = makeReq(token);
    await authenticateJWT(req, makeRes(), next);
    expect(next).toHaveBeenCalled();
    expect(req.user.id).toBe('user_1');
  });

  it('rejects a deactivated user even with a valid token (401)', async () => {
    const token = generateAccessToken({ id: 'user_2', email: 'b@x.com', role: 'user' });
    mockPool.query.mockResolvedValueOnce({ rows: [{ is_active: false }] });
    const res = makeRes();
    await authenticateJWT(makeReq(token), res, jest.fn());
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toContain('tidak aktif');
  });

  it('rejects a user missing from DB (401)', async () => {
    const token = generateAccessToken({ id: 'user_3', email: 'c@x.com', role: 'user' });
    mockPool.query.mockResolvedValueOnce({ rows: [] });
    const res = makeRes();
    await authenticateJWT(makeReq(token), res, jest.fn());
    expect(res.statusCode).toBe(401);
  });

  it('rejects when no token is provided (401)', async () => {
    const res = makeRes();
    await authenticateJWT(makeReq(), res, jest.fn());
    expect(res.statusCode).toBe(401);
    expect(mockPool.query).not.toHaveBeenCalled();
  });
});
