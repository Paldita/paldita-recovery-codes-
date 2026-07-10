import { describe, it, expect, beforeEach } from 'vitest';
import { createSessionManager, signJwt, decodeJwt } from '../security/session';

describe('Session Security Module (local test)', () => {
  let manager: any;
  const testSecret = 'test-secret-key-min-32-characters!!!';

  beforeEach(() => {
    manager = createSessionManager(testSecret, '', undefined);
  });

  it('creates and verifies a session', async () => {
    const session = manager.create('user123', 'device456');
    expect(session.accessToken).toBeDefined();
    const verified = await manager.verify(session.accessToken);
    expect(verified.userId).toBe('user123');
  });

  it('rejects expired tokens', async () => {
    const expiredPayload = { sub: 'user1', dev: 'dev1', exp: Math.floor(Date.now() / 1000) - 3600 };
    const expiredToken = signJwt(expiredPayload, testSecret);
    await expect(manager.verify(expiredToken)).rejects.toThrow('Token expired');
  });
});