import { logAudit } from '../src/utils/audit';
import { pool } from '../src/db';

jest.mock('../src/db', () => ({
  pool: { query: jest.fn(), connect: jest.fn() },
}));

const mockPool = pool as unknown as { query: jest.Mock };

describe('audit.ts fail-closed vs best-effort (fix #8)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws when audit write fails by default (fail-closed)', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('db down'));
    await expect(logAudit({ action: 'test_action' })).rejects.toThrow('db down');
  });

  it('does not throw when bestEffort is true', async () => {
    mockPool.query.mockRejectedValueOnce(new Error('db down'));
    // Tidak boleh melempar; hanya mencatat ke console.error.
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(logAudit({ action: 'test_action' }, { bestEffort: true })).resolves.toBeUndefined();
    errSpy.mockRestore();
  });

  it('inserts audit row with JSON-serialized values on success', async () => {
    mockPool.query.mockResolvedValueOnce({ rows: [] });
    await logAudit({ userId: 'u1', action: 'create', entityType: 'ea', entityId: 'ea_1', newValues: { price: 5 } });
    const [sql, params] = mockPool.query.mock.calls[0];
    expect(String(sql)).toContain('INSERT INTO audit_logs');
    expect(params).toContain('{"price":5}');
  });
});
