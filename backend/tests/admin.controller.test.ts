import { Request, Response } from 'express';
import { updateUserRole, uploadEA, updateEAPrice } from '../src/controllers/admin.controller';
import { pool } from '../src/db';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

jest.mock('../src/utils/audit', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

const mockPool = pool as unknown as { query: jest.Mock };

function makeRes(): Response & { statusCode: number; body: unknown } {
  const res: any = { statusCode: 200, body: undefined,
    status(code: number) { res.statusCode = code; return res; },
    json(payload: unknown) { res.body = payload; return res; },
  };
  return res as Response & { statusCode: number; body: unknown };
}

function makeReq(overrides: Partial<Request> = {}): Request {
  return { headers: {}, body: {}, params: {}, ...overrides } as Request;
}

describe('admin.controller (P1-3 input validation & role guard)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects role promotion to super_admin by a non-super_admin (403)', async () => {
    const req = makeReq({
      params: { id: 'user_1' },
      body: { role: 'super_admin' },
    }) as Request & { user: any };
    req.user = { id: 'admin_1', email: 'a@x.com', role: 'admin' };
    const res = makeRes();
    await updateUserRole(req, res);
    expect(res.statusCode).toBe(403);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  it('allows super_admin to promote to super_admin', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [{ id: 'user_1', email: 'x@y.com', full_name: 'X', role: 'super_admin' }] });
    const req = makeReq({ params: { id: 'user_1' }, body: { role: 'super_admin' } }) as Request & { user: any };
    req.user = { id: 'root_1', email: 'root@x.com', role: 'super_admin' };
    const res = makeRes();
    await updateUserRole(req, res);
    expect(res.statusCode).toBe(200);
    expect(mockPool.query).toHaveBeenCalled();
  });

  it('rejects upload EA with negative price (400)', async () => {
    const req = makeReq({ body: { name: 'X', slug: 'x-ea', price: -1, currency: 'USD' } }) as Request & { user: any };
    req.user = { id: 'admin_1', email: 'a@x.com', role: 'admin' };
    const res = makeRes();
    await uploadEA(req, res);
    expect(res.statusCode).toBe(400);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  it('rejects upload EA with NaN price (400)', async () => {
    const req = makeReq({ body: { name: 'X', slug: 'x-ea', price: NaN, currency: 'USD' } }) as Request & { user: any };
    req.user = { id: 'admin_1', email: 'a@x.com', role: 'admin' };
    const res = makeRes();
    await uploadEA(req, res);
    expect(res.statusCode).toBe(400);
    expect(mockPool.query).not.toHaveBeenCalled();
  });

  it('rejects upload EA with invalid slug (400)', async () => {
    const req = makeReq({ body: { name: 'X', slug: 'BAD SLUG', price: 5, currency: 'USD' } }) as Request & { user: any };
    req.user = { id: 'admin_1', email: 'a@x.com', role: 'admin' };
    const res = makeRes();
    await uploadEA(req, res);
    expect(res.statusCode).toBe(400);
  });

  it('rejects update EA price with negative value (400)', async () => {
    const req = makeReq({ params: { id: 'ea_1' }, body: { price: -1 } }) as Request & { user: any };
    req.user = { id: 'admin_1', email: 'a@x.com', role: 'admin' };
    const res = makeRes();
    await updateEAPrice(req, res);
    expect(res.statusCode).toBe(400);
    expect(mockPool.query).not.toHaveBeenCalled();
  });
});
