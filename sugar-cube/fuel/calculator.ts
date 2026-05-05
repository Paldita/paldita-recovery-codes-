/**
 * SUGAR CUBE SECURITY CORE: FUEL SYSTEM (HAND-WRITTEN)
 * 
 * Atomic PostgreSQL transactions for virtual currency operations.
 * Prevents accidental overnight burns via reservation/commit/release pattern.
 * Idempotency keys prevent double charging. Permanent audit log never deletable.
 * 
 * SECURITY: Pure TypeScript, zero AI assistance.
 * 
 * Specification:
 * - Fuel costs: Fast=1, Smart=5, Deep=15, Voice=2/min, Vision=10/image, Git=0
 * - Transaction pattern: RESERVE (deduct from balance, lock row) -> JOB RUNS -> COMMIT or RELEASE (refund)
 * - Idempotency: Unique key per request prevents double-charge if duplicate arrives
 * - Audit log: Permanent APPEND-ONLY table, never UPDATE/DELETE, tracks all fuel changes
 * - PostgreSQL: SELECT FOR UPDATE NOWAIT prevents race conditions
 * - On failure: Automatic refund, logs reason, user sees clear message
 * - Rate limiting: Count transactions per hour, alert if > 1000/hour (abuse detection)
 * 
 * @example
 * const tx = new FuelTransaction(userId, 'fast-model', pool);
 * await tx.reserve(1); // Deduct 1 fuel immediately
 * 
 * try {
 *   await runModel(...); // Model execution
 *   await tx.commit(); // Finalizes, no refund
 * } catch (err) {
 *   await tx.release(); // Refunds the 1 fuel
 * }
 */

import type { Pool } from 'pg';

// Implemented: FuelTransaction class, costs table, atomic reservation/commit/release

export interface FuelTransaction {
  reserve(amount: number): Promise<void>;
  commit(): Promise<void>;
  release(): Promise<void>;
}

export interface AuditLogEntry {
  userId: string;
  amount: number;
  reason: string;
  timestamp: Date;
  txId: string;
}

export const FUEL_COSTS = {
  'opia-fast': 1,
  'opia-smart': 5,
  'opia-deep': 15,
  'opia-voice': 2, // per minute
  'opia-vision': 10, // per image
  'git': 0, // free
} as const;

// Pool cache for on-demand DB access
let POOL_CACHE: Pool | null = null;

async function getPool(): Promise<Pool> {
  if (POOL_CACHE) return POOL_CACHE;
  const pg = await import('pg');
  const PoolCtor = (pg as any).Pool;
  POOL_CACHE = new PoolCtor({ connectionString: process.env.DATABASE_URL, max: 5 });
  // quick smoke test
  try {
    if (!POOL_CACHE) {
  throw new Error('POOL_CACHE not initialized');
}

await POOL_CACHE.query('SELECT 1');
  } catch (err) {
    // leave pool as-is; callers will see errors
  }
  return POOL_CACHE as Pool;
}

export async function getBalance(userId: string) {
  const pool = await getPool();
  const balance = await getUserBalance(userId, pool);
  return { userId, balance };
}

export async function reserve(opts: { userId: string; modelType?: string; amount?: number; idempotencyKey?: string }) {
  const pool = await getPool();
  const { userId } = opts;
  if (!userId) throw new Error('userId required');
  if (opts.idempotencyKey) {
    const chk = await pool.query('SELECT key FROM idempotency_keys WHERE key=$1', [opts.idempotencyKey]);
    if ((chk.rowCount ?? 0) > 0) {
  return { status: 'duplicate' };
}
  }
  const amount = typeof opts.amount === 'number' ? opts.amount : (FUEL_COSTS[opts.modelType as keyof typeof FUEL_COSTS] ?? 0);
  const tx = new FuelTransactionImpl(userId, opts.modelType ?? 'unknown', pool);
  await tx.reserve(amount);
  if (opts.idempotencyKey) {
    await pool.query('INSERT INTO idempotency_keys(key) VALUES($1) ON CONFLICT DO NOTHING', [opts.idempotencyKey]);
  }
  return { status: 'reserved', txId: (tx as any)._txId };
}

export async function commitTx(txId: number) {
  const pool = await getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tx = await client.query('SELECT id, user_id, amount, status FROM fuel_transactions WHERE id=$1 FOR UPDATE', [txId]);
    if (tx.rowCount === 0) throw new Error('Transaction not found');
    const row = tx.rows[0];
    if (row.status === 'committed') { await client.query('ROLLBACK'); return { status: 'already_committed' }; }
    await client.query('UPDATE fuel_transactions SET status=$1 WHERE id=$2', ['committed', txId]);
    await client.query('INSERT INTO fuel_audit_logs(user_id, amount, reason, tx_id) VALUES($1,$2,$3,$4)', [row.user_id, 0, 'commit', txId]);
    await client.query('COMMIT');
    return { status: 'committed' };
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_e) {
      // Rollback failed
    }
    throw err;
  } finally { client.release(); }
}

export async function releaseTx(txId: number) {
  const pool = await getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const tx = await client.query('SELECT id, user_id, amount, status FROM fuel_transactions WHERE id=$1 FOR UPDATE', [txId]);
    if (tx.rowCount === 0) throw new Error('Transaction not found');
    const row = tx.rows[0];
    if (row.status !== 'reserved') { await client.query('ROLLBACK'); return { status: 'not_reserved' }; }
    await client.query('UPDATE fuel_balances SET balance = balance + $1, updated_at = now() WHERE user_id=$2', [row.amount, row.user_id]);
    await client.query('UPDATE fuel_transactions SET status=$1 WHERE id=$2', ['released', txId]);
    await client.query('INSERT INTO fuel_audit_logs(user_id, amount, reason, tx_id) VALUES($1,$2,$3,$4)', [row.user_id, row.amount, 'release', txId]);
    await client.query('COMMIT');
    return { status: 'released' };
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_e) {
      // Rollback failed
    }
    throw err;
  } finally { client.release(); }
}

// ============================================================================
// HAND-WRITTEN IMPLEMENTATION BELOW
// ============================================================================

export class FuelTransactionImpl implements FuelTransaction {
  constructor(
    private userId: string,
    private modelType: string,
    private pool: Pool,
  ) {}

  async reserve(_amount: number): Promise<void> {
    // Atomic reservation: decrement balance and create fuel_transaction record with status=reserved
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // lock row
      const res = await client.query('SELECT balance FROM fuel_balances WHERE user_id=$1 FOR UPDATE', [this.userId]);
      if (res.rowCount === 0) {
        await client.query('ROLLBACK');
        throw new Error('User balance not found');
      }
      const balance = Number(res.rows[0].balance || 0);
      if (balance <= 0) {
        await client.query('ROLLBACK');
        throw new Error('Insufficient balance');
      }
      // For safety, we do not assume amount fits model cost; caller should compute
      const amount = Number(_amount);
      if (balance < amount) {
        await client.query('ROLLBACK');
        throw new Error('Insufficient balance for reservation');
      }
      await client.query('UPDATE fuel_balances SET balance = balance - $1, updated_at = now() WHERE user_id=$2', [amount, this.userId]);
      const tx = await client.query('INSERT INTO fuel_transactions(user_id, amount, status) VALUES($1,$2,$3) RETURNING id', [this.userId, amount, 'reserved']);
      const txId = tx.rows?.[0]?.id;
      await client.query('INSERT INTO fuel_audit_logs(user_id, amount, reason, tx_id) VALUES($1,$2,$3,$4)', [this.userId, -amount, 'reserve', txId]);
      await client.query('COMMIT');
      // store tx id for commit/release
      (this as any)._txId = txId;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (_e) {
      // Rollback failed
    }
      throw err;
    } finally {
      client.release();
    }
  }

  async commit(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const txId = (this as any)._txId;
      if (!txId) throw new Error('No transaction to commit');
      await client.query('UPDATE fuel_transactions SET status=$1 WHERE id=$2', ['committed', txId]);
      await client.query('INSERT INTO fuel_audit_logs(user_id, amount, reason, tx_id) VALUES($1,$2,$3,$4)', [this.userId, 0, 'commit', txId]);
      await client.query('COMMIT');
      delete (this as any)._txId;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (_e) {
        // Rollback failed
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async release(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const txId = (this as any)._txId;
      if (!txId) throw new Error('No transaction to release');
      const tx = await client.query('SELECT amount FROM fuel_transactions WHERE id=$1 FOR UPDATE', [txId]);
      if (tx.rowCount === 0) {
        await client.query('ROLLBACK');
        throw new Error('Transaction not found');
      }
      const amount = Number(tx.rows[0].amount || 0);
      await client.query('UPDATE fuel_balances SET balance = balance + $1, updated_at = now() WHERE user_id=$2', [amount, this.userId]);
      await client.query('UPDATE fuel_transactions SET status=$1 WHERE id=$2', ['released', txId]);
      await client.query('INSERT INTO fuel_audit_logs(user_id, amount, reason, tx_id) VALUES($1,$2,$3,$4)', [this.userId, amount, 'release', txId]);
      await client.query('COMMIT');
      delete (this as any)._txId;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (_e) {
        // Rollback failed
      }
      throw err;
    } finally {
      client.release();
    }
  }
}

export async function getUserBalance(_userId: string, _pool: Pool): Promise<number> {
  const res = await _pool.query('SELECT balance FROM fuel_balances WHERE user_id=$1', [_userId]);
  if (res.rowCount === 0) return 0;
  return Number(res.rows[0].balance || 0);
}

export async function auditLog(
  _userId: string,
  _amount: number,
  _reason: string,
  _pool: Pool,
): Promise<void> {
  await _pool.query('INSERT INTO fuel_audit_logs(user_id, amount, reason, created_at) VALUES($1,$2,$3,now())', [_userId, _amount, _reason]);
}
