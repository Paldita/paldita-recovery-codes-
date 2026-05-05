/**
 * HMAC Verification Integration for WebSocket Handshake
 * Connects to instruction.ts for signed frame verification
 */

import crypto from 'node:crypto';
import type { RedisClientType as Redis } from 'redis';
import { createInstructionVerifier, SignedInstruction } from './instruction.js';

export interface SignedFrame {
  instruction: unknown;
  nonce: string;
  timestamp: number;
  signature: string;
}

export interface HmacVerificationResult {
  valid: boolean;
  instruction?: unknown;
  error?: string;
}

/**
 * Verify HMAC-SHA256 signature and check for replay attacks
 * Optionally uses Redis for nonce tracking. Returns verified instruction on success.
 */
export async function verifyFrameSignature(
  frame: unknown,
  secretKey: string,
  redis?: Redis,
): Promise<HmacVerificationResult> {
  try {
    if (!frame || typeof frame !== 'object') return { valid: false, error: 'Invalid frame format' };
    const typed = frame as SignedFrame;
    if (!typed.nonce || !typed.timestamp || !typed.signature) return { valid: false, error: 'Missing signature fields' };

    // Timestamp window
    const now = Date.now();
    if (Math.abs(now - typed.timestamp) > 30_000) return { valid: false, error: 'Timestamp outside window' };

    // Use instruction verifier for replay protection
    const verifier = createInstructionVerifier(secretKey, redis as any);
    const instruction = await verifier.verify(typed as SignedInstruction);
    return { valid: true, instruction };
  } catch (err: any) {
    return { valid: false, error: String(err) };
  }
}

export function computeTestHmac(payload: string, secretKey: string): string {
  return base64Url(crypto.createHmac('sha256', secretKey).update(payload).digest());
}

function base64Url(buf: Buffer) {
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
