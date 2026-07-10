import { describe, it, expect } from 'vitest';
import { getUserBalance, auditLog } from '../fuel/calculator';

class FakePool {
  async query(sql: string, params: any[]) {
    if (sql.startsWith('SELECT balance FROM fuel_balances')) {
      return { rowCount: 1, rows: [{ balance: 42 }] };
    }
    if (sql.startsWith('INSERT INTO fuel_audit_logs')) {
      return { rowCount: 1 };
    }
    return { rowCount: 0, rows: [] };
  }
}

describe('Fuel calculator - basic DB helpers', () => {
  it('getUserBalance returns numeric balance', async () => {
    const pool = new FakePool() as any;
    const b = await getUserBalance('user1', pool);
    expect(typeof b).toBe('number');
    expect(b).toBe(42);
  });

  it('auditLog inserts a log without throwing', async () => {
    const pool = new FakePool() as any;
    await expect(auditLog('user1', 5, 'test', pool)).resolves.toBeUndefined();
  });
});