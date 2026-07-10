import { describe, it, expect } from 'vitest';
import { initializeSecurityWalls } from '../security/walls';

describe('Security Walls - Rate Limiting', () => {
  it('blocks when rate limit exceeded (in-memory fallback)', async () => {
    const walls = initializeSecurityWalls({}, {} as any, undefined as any);
    // small limit for test
    let threw = false;
    try {
      for (let i = 0; i < 6; i++) {
        await walls.enforceRateLimit('test', 'client1', 5);
      }
    } catch (err: any) {
      threw = true;
      expect(String(err.message)).toContain('Rate limit exceeded');
    }
    expect(threw).toBe(true);
  });
});