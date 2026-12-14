import { uploadBacktest } from '../src/controllers/backtest.controller';
import { pool } from '../src/db';
import { produceParseJob } from '@easaas/parser';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

jest.mock('../src/utils/audit', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@easaas/parser', () => ({
  produceParseJob: jest.fn().mockResolvedValue(undefined),
}));

const mockPool = pool as unknown as { query: jest.Mock };
const mockProduce = produceParseJob as jest.Mock;

function makeRes() {
  const res: any = { statusCode: 200, body: undefined,
    status(code: number) { res.statusCode = code; return res; },
    json(payload: unknown) { res.body = payload; return res; },
  };
  return res;
}

function makeReq(fileName: string) {
  const req: any = {
    body: { ea_id: '11111111-2222-3333-4444-555555555555' },
    file: { originalname: fileName, buffer: Buffer.from('<html/>'), mimetype: 'text/html' },
    ip: '127.0.0.1',
    headers: {},
  };
  req.user = { id: 'user_1', email: 'a@x.com', role: 'user' };
  return req;
}

describe('backtest upload (P1-7 file_path sanitization)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sanitizes a path-traversal filename before storing file_path', async () => {
    mockPool.query
      .mockResolvedValueOnce({ rows: [{ id: 'ea_1' }] })   // SELECT ea exists
      .mockResolvedValueOnce({ rows: [{ id: 'bt_1' }] });  // INSERT backtest

    const res = makeRes();
    await uploadBacktest(makeReq('../../../etc/passwd.html'), res);

    expect(res.statusCode).toBe(202);

    // INSERT backtest_data harus memakai file_path yang aman: tanpa '..' dan
    // tanpa jalur asli; basename = <uuid>-passwd.html di bawah uploads/.
    const insertCall = mockPool.query.mock.calls.find((c) => /INSERT INTO backtest_data/.test(String(c[0])));
    const filePath = insertCall[1][3];
    expect(filePath).toMatch(/^uploads\/[0-9a-f-]{36}-[a-zA-Z0-9._-]+\.html$/);
    expect(filePath).not.toContain('..');
    expect(filePath).not.toContain('etc');

    // job parsing menerima file_path yang sama (aman).
    expect(mockProduce).toHaveBeenCalled();
    const job = mockProduce.mock.calls[0][0];
    expect(job.filePath).toBe(filePath);
  });

  it('rejects invalid ea_id with 400 before touching DB', async () => {
    const req = makeReq('report.html');
    req.body.ea_id = 'not-a-uuid';
    const res = makeRes();
    await uploadBacktest(req, res);
    expect(res.statusCode).toBe(400);
    expect(mockPool.query).not.toHaveBeenCalled();
    expect(mockProduce).not.toHaveBeenCalled();
  });
});
