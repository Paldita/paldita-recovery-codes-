/**
 * Fuel Middleware Integration
 * Connects to fuel/calculator.ts for atomic transactions
 * Wraps around method execution in gateway
 */

import type { Pool } from 'pg';

export interface FuelCheckResult {
  allowed: boolean;
  currentBalance: number;
  requiredFuel: number;
  reason?: string;
}

export interface FuelReservation {
  txId: string;
  userId: string;
  amount: number;
  reserved: boolean;
}

/**
 * Check if user has sufficient fuel before executing method
 */
export async function checkFuelBalance(
  userId: string,
  fuelCost: number,
  pool: Pool,
): Promise<FuelCheckResult> {
  try {
    const result = await pool.query(
      'SELECT fuel_balance FROM user_accounts WHERE id = $1 FOR UPDATE NOWAIT',
      [userId],
    );

    if (result.rows.length === 0) {
      return { allowed: false, currentBalance: 0, requiredFuel: fuelCost, reason: 'User not found' };
    }

    const currentBalance = Number(result.rows[0].fuel_balance) as number;
    const allowed = currentBalance >= fuelCost;

    return { allowed, currentBalance, requiredFuel: fuelCost };
  } catch (err) {
    return {
      allowed: false,
      currentBalance: 0,
      requiredFuel: fuelCost,
      reason: `Fuel check failed: ${String(err)}`,
    };
  }
}

/**
 * Reserve fuel before operation (atomic with PostgreSQL)
 * Returns reservation ID for later commit/release
 */
export async function reserveFuel(
  userId: string,
  amount: number,
  operationType: string,
  idempotencyKey: string,
  pool: Pool,
): Promise<FuelReservation> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Check idempotency
    const existing = await client.query(
      'SELECT id FROM fuel_audit_log WHERE idempotency_key = $1',
      [idempotencyKey],
    );
    if (existing.rows.length > 0) {
      return {
        txId: existing.rows[0].id as string,
        userId,
        amount,
        reserved: true,
      };
    }

    // Deduct fuel (lock row)
    const result = await client.query(
      `UPDATE user_accounts 
       SET fuel_balance = fuel_balance - $1, fuel_reserved = fuel_reserved + $1
       WHERE id = $2 AND fuel_balance >= $1
       RETURNING fuel_balance`,
      [amount, userId],
    );

    if (result.rows.length === 0) {
      throw new Error('Insufficient fuel or user not found');
    }

    // Create audit entry
    const audit = await client.query(
      `INSERT INTO fuel_audit_log 
       (user_id, amount, operation_type, status, idempotency_key, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id`,
      [userId, -amount, operationType, 'reserved', idempotencyKey],
    );

    await client.query('COMMIT');

    return {
      txId: audit.rows[0].id as string,
      userId,
      amount,
      reserved: true,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Commit fuel deduction (finalize transaction)
 */
export async function commitFuel(txId: string, pool: Pool): Promise<void> {
  await pool.query(
    `UPDATE fuel_audit_log 
     SET status = 'committed' 
     WHERE id = $1`,
    [txId],
  );
}

/**
 * Release fuel (refund on error)
 */
export async function releaseFuel(
  userId: string,
  amount: number,
  txId: string,
  pool: Pool,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Restore fuel
    await client.query(
      `UPDATE user_accounts 
       SET fuel_balance = fuel_balance + $1, fuel_reserved = fuel_reserved - $1
       WHERE id = $2`,
      [amount, userId],
    );

    // Mark as refunded
    await client.query(
      `UPDATE fuel_audit_log 
       SET status = 'refunded', notes = $1
       WHERE id = $2`,
      ['Operation failed or cancelled', txId],
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
