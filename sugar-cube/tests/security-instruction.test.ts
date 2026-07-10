import { describe, it, expect } from 'vitest';
import { createInstructionSigner, createInstructionVerifier } from '../security/instruction';

describe('Instruction Signing Security Module', () => {
  const testSecret = 'secret-key-min-32-characters-required-!!!';

  describe('Instruction Signer', () => {
    it('should sign an instruction', () => {
      const signer = createInstructionSigner(testSecret);
      const instruction = { method: 'execute', tool: 'bash', args: ['ls'] };
      const signed = signer.sign(instruction);

      expect(signed).toBeDefined();
      expect(signed.instruction).toEqual(instruction);
      expect(signed.nonce).toBeDefined();
      expect(signed.nonce.length).toBe(32); // 16 bytes = 32 hex chars
      expect(signed.timestamp).toBeDefined();
      expect(signed.signature).toBeDefined();
    });

    it('should generate unique nonces', () => {
      const signer = createInstructionSigner(testSecret);
      const signed1 = signer.sign({ test: 1 });
      const signed2 = signer.sign({ test: 2 });

      expect(signed1.nonce).not.toBe(signed2.nonce);
    });
  });

  describe('Instruction Verifier', () => {
    it('should verify a valid signature', async () => {
      const signer = createInstructionSigner(testSecret);
      const instruction = { method: 'execute', tool: 'bash', args: ['echo', 'test'] };
      const signed = signer.sign(instruction);

      const verifier = createInstructionVerifier(testSecret);
      const verified = await verifier.verify(signed);

      expect(verified).toEqual(instruction);
    });

    it('should reject a tampered payload', async () => {
      const signer = createInstructionSigner(testSecret);
      const instruction = { method: 'execute', tool: 'bash', args: ['echo', 'test'] };
      const signed = signer.sign(instruction);

      // Tamper with the instruction
      const tampered = {
        ...signed,
        instruction: { method: 'execute', tool: 'bash', args: ['rm', '-rf', '/'] },
      };

      const verifier = createInstructionVerifier(testSecret);
      await expect(verifier.verify(tampered)).rejects.toThrow('Invalid signature');
    });

    it('should reject an invalid signature', async () => {
      const signer = createInstructionSigner(testSecret);
      const signed = signer.sign({ test: 1 });

      // Modify the signature
      const tampered = {
        ...signed,
        signature: 'invalidsignaturebadbadbadbadbad',
      };

      const verifier = createInstructionVerifier(testSecret);
      await expect(verifier.verify(tampered)).rejects.toThrow('Invalid signature');
    });

    it('should reject a timestamp outside the 30-second window', async () => {
      const signer = createInstructionSigner(testSecret);
      const signed = signer.sign({ test: 1 });

      // Make timestamp very old (outside 30-second window)
      const outdated = {
        ...signed,
        timestamp: Date.now() - 60000, // 60 seconds ago
      };

      const verifier = createInstructionVerifier(testSecret);
      await expect(verifier.verify(outdated)).rejects.toThrow('Timestamp outside allowed window');
    });

    it('should reject a replayed nonce', async () => {
      const signer = createInstructionSigner(testSecret);
      const signed = signer.sign({ test: 1 });

      const verifier = createInstructionVerifier(testSecret);
      
      // First verification should pass
      const verified1 = await verifier.verify(signed);
      expect(verified1).toBeDefined();

      // Second verification with same nonce should fail (replay detection)
      await expect(verifier.verify(signed)).rejects.toThrow('Replay detected');
    });
  });

  describe('Secret Key Validation', () => {
    it('should reject a secret key that is too short', () => {
      expect(() => createInstructionSigner('short')).toThrow('Secret key must be at least 32 characters');
    });

    it('should reject verification with a different secret', async () => {
      const signer = createInstructionSigner(testSecret);
      const signed = signer.sign({ test: 1 });

      const wrongSecret = 'different-secret-key-min-32-chars!!!';
      const verifier = createInstructionVerifier(wrongSecret);

      await expect(verifier.verify(signed)).rejects.toThrow('Invalid signature');
    });
  });
});
