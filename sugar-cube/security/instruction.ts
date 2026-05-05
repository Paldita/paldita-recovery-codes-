/**
 * SUGAR CUBE SECURITY CORE: INSTRUCTION SIGNING (HAND-WRITTEN)
 * 
 * Creates and verifies HMAC-SHA256 signed instructions.
 * Every WebSocket frame between Main Engine and Secondary Engine must be signed.
 * Prevents replay attacks with nonce + timestamp window (30 seconds).
 * 
 * SECURITY: Pure TypeScript, zero AI assistance. This file is the trust anchor.
 * 
 * Specification:
 * - Algorithm: HMAC-SHA256
 * - Nonce: 32-byte random hex, unique per message
 * - Timestamp: Unix milliseconds, must be within 30 seconds of now
 * - Signature format: base64url encoded HMAC-SHA256(key, payload)
 * - Replay protection: nonce + timestamp must not have been seen before (Redis store)
 * 
 * @example
 * const signer = createInstructionSigner('secret-key-min-32-chars-required-!!!');
 * const signed = signer.sign({ method: 'execute', tool: 'bash', args: ['ls'] });
 * // signed = { instruction, nonce, timestamp, signature }
 * 
 * const verifier = createInstructionVerifier('secret-key-min-32-chars-required-!!!');
 * const verified = await verifier.verify(signed); // throws if invalid
 */

import crypto from 'node:crypto';
import type { RedisClientType as Redis } from 'redis';

function base64Url(buf: Buffer) {
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function validateSecretKeyLength(key: string) {
  if (!key || key.length < 32) throw new Error('Secret key must be at least 32 characters');
}

function generateNonce(): string {
  return crypto.randomBytes(16).toString('hex'); // 32 hex chars
}

function computeHmacSha256(key: string, payload: string): string {
  return base64Url(crypto.createHmac('sha256', key).update(payload).digest());
}

export type SignedInstruction = {
  instruction: unknown;
  nonce: string; // 32-char hex
  timestamp: number; // Unix milliseconds
  signature: string; // base64url HMAC-SHA256
};

export interface InstructionSigner {
  sign(instruction: unknown): SignedInstruction;
}

export interface InstructionVerifier {
  verify(signed: SignedInstruction): Promise<unknown>;
}

export function createInstructionSigner(secretKey: string): InstructionSigner {
  validateSecretKeyLength(secretKey);
  return {
    sign(instruction: unknown) {
      const payload = JSON.stringify(instruction ?? null);
      const nonce = generateNonce();
      const timestamp = Date.now();
      const signing = `${nonce}.${timestamp}.${payload}`;
      const signature = computeHmacSha256(secretKey, signing);
      return { instruction, nonce, timestamp, signature };
    },
  };
}

async function checkReplayAttack(redis: Redis | undefined, nonce: string, timestamp: number) {
  const now = Date.now();
  if (Math.abs(now - timestamp) > 30_000) throw new Error('Timestamp outside allowed window');
  // If Redis provided, use SETNX pattern to record nonce
  if (redis && (redis as any).set) {
    const key = `nonce:${nonce}`;
    const res = await (redis as any).set(key, '1', { NX: true, EX: 60 });
    if (!res) throw new Error('Replay detected: nonce already used');
  } else {
    // Fallback: in-memory map (best-effort)
    if (!(global as any).__sugarcube_nonces) (global as any).__sugarcube_nonces = new Set<string>();
    const s = (global as any).__sugarcube_nonces as Set<string>;
    if (s.has(nonce)) throw new Error('Replay detected: nonce already used');
    s.add(nonce);
    setTimeout(() => s.delete(nonce), 60_000);
  }
}

export function createInstructionVerifier(secretKey: string, redis?: Redis): InstructionVerifier {
  validateSecretKeyLength(secretKey);
  return {
    async verify(signed: SignedInstruction) {
      if (!signed || typeof signed !== 'object') throw new Error('Invalid signed instruction');
      const { nonce, timestamp, signature, instruction } = signed as SignedInstruction;
      if (!nonce || !timestamp || !signature) throw new Error('Missing fields in signed instruction');
      await checkReplayAttack(redis, nonce, timestamp);
      const payload = JSON.stringify(instruction ?? null);
      const signing = `${nonce}.${timestamp}.${payload}`;
      const expected = computeHmacSha256(secretKey, signing);
      const sigBuf = Buffer.from(signature);
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        throw new Error('Invalid signature');
      }
      return instruction;
    },
  };
}
