import { Request, Response } from 'express';
import { listEas, getEaBySlug } from '../src/controllers/ea.controller';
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

const activeEa = {
  id: 'ea_1', name: 'Golden Scalper', slug: 'golden-scalper',
  description: 'd', short_description: 'sd', price: 99, currency: 'USD',
  ea_score: 88, risk_grade: 'A', is_featured: true, tags: ['scalping'],
  version: '1.0.0', preview_image_url: null, is_active: true,
};

describe('EA public endpoint (P2-1)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('listEas returns only active EAs', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [activeEa] });
    const res = makeRes();
    await listEas({} as Request, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.eas).toHaveLength(1);
    const sql = mockPool.query.mock.calls[0][0] as string;
    expect(sql).toContain('is_active = true');
  });

  it('listEas does not expose internal columns', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [activeEa] });
    const res = makeRes();
    await listEas({} as Request, res);
    const sql = mockPool.query.mock.calls[0][0] as string;
    expect(sql).not.toContain('seller_id');
    expect(sql).not.toContain('file_path');
  });

  it('getEaBySlug returns the matching active EA', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [activeEa] });
    const res = makeRes();
    const req = { params: { slug: 'golden-scalper' } } as unknown as Request;
    await getEaBySlug(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.ea.slug).toBe('golden-scalper');
  });

  it('getEaBySlug returns 404 when slug not found', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] });
    const res = makeRes();
    const req = { params: { slug: 'missing-ea' } } as unknown as Request;
    await getEaBySlug(req, res);
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toContain('tidak ditemukan');
  });
});
