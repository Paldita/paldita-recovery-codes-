import { describe, it, expect, beforeEach } from 'vitest';
import { createSessionManager, signJwt, decodeJwt } from '../security/session';

describe('Session Security Module', () => {
  let manager: any;
  const testSecret = 'test-secret-key-min-32-characters!!!';

  beforeEach(() => {
    manager = createSessionManager(testSecret, '', undefined);
  });

  describe('Session Creation', () => {
    it('should create a valid session with access and refresh tokens', () => {
      const session = manager.create('user123', 'device456');
      
      expect(session).toBeDefined();
      expect(session.accessToken).toBeDefined();
      expect(session.refreshToken).toBeDefined();
      expect(session.expiresIn).toBe(15 * 60); // 15 minutes
    });

    it('should sign JWT with valid payload', () => {
      const token = signJwt({ sub: 'user1', exp: 9999999999 }, testSecret);
      const decoded = decodeJwt(token);
      
      expect(decoded.sub).toBe('user1');
      expect(decoded.exp).toBe(9999999999);
    });
  });

  describe('Token Verification', () => {
    it('should verify a valid token', async () => {
      const session = manager.create('user123', 'device456');
      const verified = await manager.verify(session.accessToken);
      
      expect(verified).toBeDefined();
      expect(verified.userId).toBe('user123');
      expect(verified.deviceId).toBe('device456');
    });

    it('should reject an expired token', async () => {
      const expiredPayload = {
        sub: 'user1',
        dev: 'dev1',
        exp: Math.floor(Date.now() / 1000) - 3600, // 1 hour ago
      };
      const expiredToken = signJwt(expiredPayload, testSecret);
      
      await expect(manager.verify(expiredToken)).rejects.toThrow('Token expired');
    });

    it('should reject an invalid token', async () => {
      const invalidToken = 'invalid.token.here';
      
      await expect(manager.verify(invalidToken)).rejects.toThrow();
    });
  });

  describe('Session Revocation', () => {
    it('should revoke a session by token ID', async () => {
      const session = manager.create('user1', 'device1');
      const verified = await manager.verify(session.accessToken);
      
      // Get JTI from token
      const decoded = decodeJwt(session.accessToken);
      const jti = String(decoded['jti'] ?? '');
      
      await manager.revoke(jti);
      
      // Now verification should fail
      await expect(manager.verify(session.accessToken)).rejects.toThrow('Token revoked');
    });

    it('should revoke all sessions for a user', async () => {
      const session1 = manager.create('user1', 'device1');
      const session2 = manager.create('user1', 'device2');
      
      await manager.revokeAll('user1');
      
      // Both tokens should be invalidated
      await expect(manager.verify(session1.accessToken)).rejects.toThrow();
      await expect(manager.verify(session2.accessToken)).rejects.toThrow();
    });
  });

  describe('Refresh Token', () => {
    it('should refresh an expired session', async () => {
      const session = manager.create('user1', 'device1');
      const newSession = await manager.refresh(session.refreshToken);
      
      expect(newSession.accessToken).toBeDefined();
      expect(newSession.refreshToken).toBeDefined();
      expect(newSession.accessToken).not.toBe(session.accessToken);
    });

    it('should reject an already-used refresh token', async () => {
      const session = manager.create('user1', 'device1');
      
      // Use the refresh token
      const newSession = await manager.refresh(session.refreshToken);
      expect(newSession).toBeDefined();
      
      // Try to use it again
      await expect(manager.refresh(session.refreshToken)).rejects.toThrow('Invalid or already used');
    });
  });
});
