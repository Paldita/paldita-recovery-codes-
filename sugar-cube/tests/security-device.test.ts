import { describe, it, expect } from 'vitest';
import { getDeviceFingerprint, bindDeviceToUser, verifyDeviceBinding } from '../security/device';

class FakePool {
  storage: Record<string, any> = {};
  async query(sql: string, params: any[]) {
    if (sql.startsWith('INSERT INTO device_trust_cards')) {
      const id = Object.keys(this.storage).length + 1;
      const fingerprint = params[1];
      this.storage[fingerprint] = { id, user_id: params[0], fingerprint, trust_score: params[2] };
      return { rows: [{ id }], rowCount: 1 };
    }
    if (sql.startsWith('SELECT fingerprint')) {
      const fingerprint = params[1];
      const row = this.storage[fingerprint];
      if (row) return { rowCount: 1, rows: [row] };
      return { rowCount: 0, rows: [] };
    }
    if (sql.startsWith('UPDATE device_trust_cards')) {
      return { rowCount: 1 };
    }
    return { rowCount: 0, rows: [] };
  }
}

describe('Device fingerprinting and trust card', () => {
  it('generates a fingerprint and binds/verifies using fake pool', async () => {
    const fp = await getDeviceFingerprint();
    expect(fp.combinedHash).toBeDefined();
    expect(fp.combinedHash.length).toBeGreaterThan(10);

    const pool = new FakePool() as any;
    const card = await bindDeviceToUser('user1', fp, pool);
    expect(card).toBeDefined();
    expect(card.userId).toBe('user1');

    const ok = await verifyDeviceBinding('user1', fp, pool);
    expect(ok).toBe(true);
  });

  it('verifyDeviceBinding returns false when not bound', async () => {
    const fp = await getDeviceFingerprint();
    const pool = new FakePool() as any;
    const ok = await verifyDeviceBinding('user-not-bound', fp, pool);
    expect(ok).toBe(false);
  });
});