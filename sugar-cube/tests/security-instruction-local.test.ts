import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createInstructionSigner, createInstructionVerifier } from '../security/instruction';

describe('Instruction Module (local test)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  let signer: ReturnType<typeof createInstructionSigner>;
  let verifier: ReturnType<typeof createInstructionVerifier>;

  beforeEach(() => {
    signer = createInstructionSigner(secret);
    verifier = createInstructionVerifier(secret, undefined as any);
  });

  it('verifies a valid signed instruction', async () => {
    const signed = signer.sign({ action: 'test', payload: { x: 1 } });
    await expect(verifier.verify(signed)).resolves.toEqual(signed.instruction);
  });

  it('rejects replayed nonce', async () => {
    const signed = signer.sign({ action: 'test', payload: { x: 1 } });
    await expect(verifier.verify(signed)).resolves.toBeDefined();
    await expect(verifier.verify(signed)).rejects.toThrow(/Replay detected|nonce/i);
  });

  it('rejects expired timestamp', async () => {
    const past = Date.now() - 60_000;
    vi.useFakeTimers();
    vi.setSystemTime(past);
    const signed = signer.sign({ action: 'test', payload: { x: 1 } });
    vi.useRealTimers();
    await expect(verifier.verify(signed)).rejects.toThrow(/Timestamp outside allowed window|expired/i);
  });
});