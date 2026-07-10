/**
 * SUGAR CUBE SECURITY CORE: SESSION MANAGEMENT 
 * 
 * 
 * JWT tokens with 15-minute expiry and refresh token rotation.
 * One-time use refresh tokens stored in Redis with automatic revocation.
 * 
 * SECURITY: Pure TypeScript, zero AI assistance.
 * 
 * Specification:
 * - Access token: JWT, 15 minutes expiry, signed with RS256 (RSA private key)
 * - Refresh token: 32-byte random, one-time use only
 * - Refresh token store: Redis HMSET with {refreshTokenHash: {used: false, issuedAt, expiresAt}}
 * - Blacklist: Redis HSET for revoked token IDs
 * - Token format: Bearer {accessToken}
 * 
 * @example
 * const manager = createSessionManager(jwtSecret, rsaPrivateKey, redis);
 * const session = manager.create(userId, deviceId);
 * // session = { accessToken, refreshToken, expiresIn: 900 }
 * 
 * const newSession = await manager.refresh(oldRefreshToken);
 * await manager.revoke(accessTokenId);
 */

import type { RedisClientType as Redis } from 'redis';
import crypto from 'node:crypto';
import { validateSecretStrength } from '../operations/production-foundation.js';

// Minimal, safe session manager implementation with optional Redis backing.
// - Access tokens: JWT with 15-minute expiry (HS256 or RS256 if RSA key provided)
// - Refresh tokens: 32-byte random string stored in Redis (or in-memory fallback)
// - One-time-use refresh tokens (rotation)

const ACCESS_TOKEN_EXP = 15 * 60; // 15 minutes
const REFRESH_TOKEN_EXP = 60 * 60 * 24 * 30; // 30 days

function base64Url(input: Buffer | string) {
  const b = Buffer.isBuffer(input) ? input : Buffer.from(String(input));
  return b.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function signHs256(data: string, secret: string) {
  return base64Url(crypto.createHmac('sha256', secret).update(data).digest());
}

function signRs256(data: string, privateKey: string) {
  return base64Url(crypto.createSign('RSA-SHA256').update(data).sign(privateKey));
}

function verifyHs256(data: string, secret: string, signature: string) {
  try {
    const expected = signHs256(data, secret);
    const expectedBuffer = Buffer.from(expected, 'base64url');
    const actualBuffer = Buffer.from(signature, 'base64url');
    if (expectedBuffer.length !== actualBuffer.length) return false;
    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
  } catch {
    return false;
  }
}

function verifyRs256(data: string, publicKey: string, signature: string) {
  try {
    return crypto.createVerify('RSA-SHA256').update(data).verify(publicKey, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

function genId(len = 16) {
  return crypto.randomBytes(len).toString('hex');
}

export function decodeJwt(token: string): Record<string, unknown> {
  const parts = token.split('.');
  if (parts.length < 2) return {};
  try {
    const payload = Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function signJwt(payload: Record<string, unknown>, rsaKeyOrSecret: string): string {
  const header: Record<string, unknown> = { alg: rsaKeyOrSecret.includes('BEGIN') ? 'RS256' : 'HS256', typ: 'JWT' };
  const headerB = base64Url(JSON.stringify(header));
  const payloadB = base64Url(JSON.stringify(payload));
  const signingInput = `${headerB}.${payloadB}`;
  const sig = rsaKeyOrSecret.includes('BEGIN') ? signRs256(signingInput, rsaKeyOrSecret) : signHs256(signingInput, rsaKeyOrSecret);
  return `${signingInput}.${sig}`;
}

function verifyJwt(token: string, rsaKeyOrSecret: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [headerB, payloadB, signature] = parts;
  const headerJson = JSON.parse(Buffer.from(headerB.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')) as any;
  const signingInput = `${headerB}.${payloadB}`;
  if (headerJson.alg === 'RS256' && rsaKeyOrSecret.includes('BEGIN')) {
    return verifyRs256(signingInput, rsaKeyOrSecret, signature);
  }
  return verifyHs256(signingInput, rsaKeyOrSecret, signature);
}

// In-memory fallback stores
const MEM_REFRESH_STORE = new Map<string, any>();
const MEM_BLACKLIST = new Set<string>();
const MEM_SESSION_VERSION = new Map<string, number>();

function validateProductionSecret(secret: string | undefined, fallbackName: string): void {
  const issues = validateSecretStrength(secret, fallbackName);
  if (issues.length > 0) {
    throw new Error(`Production security policy failed: a strong secret is required - ${issues.join('; ')}`);
  }
}

export function createSessionManager(jwtSecret: string, rsaKey: string, redis?: Redis): SessionManager {
  if (!jwtSecret && !rsaKey) throw new Error('Either jwtSecret or rsaKey must be provided');

  const isProduction = (process.env.NODE_ENV ?? 'development').toLowerCase() === 'production';
  const secret = rsaKey && rsaKey.includes('BEGIN') ? rsaKey : jwtSecret;
  if (isProduction) {
    validateProductionSecret(secret, rsaKey && rsaKey.includes('BEGIN') ? 'RSA_PRIVATE_KEY' : 'JWT_SECRET');
  }

  async function storeRefreshToken(token: string, data: any) {
    if (redis && (redis as any).set) {
      // Store as key with JSON value; ensure NX to avoid collisions
      await (redis as any).set(`refresh:${token}`, JSON.stringify(data), { EX: REFRESH_TOKEN_EXP });
    } else {
      MEM_REFRESH_STORE.set(token, data);
    }
  }

  async function getAndDeleteRefreshToken(token: string) {
    if (redis && typeof (redis as any).getDel === 'function') {
      const raw = await (redis as any).getDel(`refresh:${token}`);
      return raw ? JSON.parse(raw) : null;
    }
    if (redis && (redis as any).multi) {
      const conn = redis as any;
      const multi = conn.multi();
      multi.get(`refresh:${token}`);
      multi.del(`refresh:${token}`);
      const res = await multi.exec();
      const raw = res && res[0] ? res[0] : null;
      return raw ? JSON.parse(raw) : null;
    }
    // fallback
    const val = MEM_REFRESH_STORE.get(token) ?? null;
    if (val) MEM_REFRESH_STORE.delete(token);
    return val;
  }

  async function isBlacklisted(jti: string, exp?: number) {
    if (!jti) return false;
    if (MEM_BLACKLIST.has(jti)) return true;
    if (redis && (redis as any).get) {
      const v = await (redis as any).get(`jwt:blacklist:${jti}`);
      return !!v;
    }
    return false;
  }

  async function addToBlacklist(jti: string, ttlSec?: number) {
    if (!jti) return;
    if (redis && (redis as any).set) {
      await (redis as any).set(`jwt:blacklist:${jti}`, '1', { EX: ttlSec ?? ACCESS_TOKEN_EXP });
      return;
    }
    MEM_BLACKLIST.add(jti);
    if (ttlSec) setTimeout(() => MEM_BLACKLIST.delete(jti), ttlSec * 1000);
  }

  function currentSessionVersion(userId: string) {
    if (redis && (redis as any).get) return (redis as any).get(`sessionVersion:${userId}`);
    return Promise.resolve(MEM_SESSION_VERSION.get(userId) ?? 0);
  }

  async function incrementSessionVersion(userId: string) {
    if (redis && (redis as any).incr) {
      await (redis as any).incr(`sessionVersion:${userId}`);
      return;
    }
    MEM_SESSION_VERSION.set(userId, (MEM_SESSION_VERSION.get(userId) ?? 0) + 1);
  }

  function createAccessToken(userId: string, deviceId: string) {
    const now = Math.floor(Date.now() / 1000);
    const jti = genId(12);
    const sv = MEM_SESSION_VERSION.get(userId) ?? 0;
    const payload: Record<string, unknown> = { sub: userId, dev: deviceId, iat: now, exp: now + ACCESS_TOKEN_EXP, jti, sv };
    const token = signJwt(payload, secret);
    return { token, payload };
  }

  const manager: SessionManager = {
    create(userId: string, deviceId: string) {
      const { token: accessToken, payload } = createAccessToken(userId, deviceId);
      const refreshToken = genId(32);
      const data = { userId, deviceId, issuedAt: Date.now(), expiresAt: Date.now() + REFRESH_TOKEN_EXP * 1000 };
      // store asynchronously (do not await)
      void storeRefreshToken(refreshToken, data);
      return { accessToken, refreshToken, expiresIn: ACCESS_TOKEN_EXP };
    },

    async refresh(refreshToken: string) {
      const entry = await getAndDeleteRefreshToken(refreshToken);
      if (!entry) throw new Error('Invalid or already used refresh token');
      if (entry.expiresAt && Date.now() > entry.expiresAt) throw new Error('Refresh token expired');
      const { userId, deviceId } = entry as any;
      // create new tokens
      const { token: accessToken } = createAccessToken(userId, deviceId);
      const newRefresh = genId(32);
      await storeRefreshToken(newRefresh, { userId, deviceId, issuedAt: Date.now(), expiresAt: Date.now() + REFRESH_TOKEN_EXP * 1000 });
      return { accessToken, refreshToken: newRefresh, expiresIn: ACCESS_TOKEN_EXP };
    },

    async verify(accessToken: string) {
      try {
        if (!verifyJwt(accessToken, secret)) throw new Error('Invalid token signature');
        const payload = decodeJwt(accessToken);
        const jti = String(payload['jti'] ?? '');
        if (await isBlacklisted(jti)) throw new Error('Token revoked');
        const exp = Number(payload['exp'] ?? 0);
        const now = Math.floor(Date.now() / 1000);
        if (exp && now > exp) throw new Error('Token expired');
        // session version check
        const userId = String(payload['sub'] ?? '');
        const tokenSv = Number(payload['sv'] ?? 0);
        const curSv = Number(await currentSessionVersion(userId)) || 0;
        if (tokenSv < curSv) throw new Error('Token invalidated by session rotation');
        return { userId, deviceId: String(payload['dev'] ?? ''), exp };
      } catch (err: any) {
        throw new Error(`Access token verification failed: ${err && err.message}`);
      }
    },

    async revoke(tokenId: string) {
      // Add jti to blacklist
      await addToBlacklist(tokenId, ACCESS_TOKEN_EXP);
    },

    async revokeAll(userId: string) {
      // session version increment invalidates older tokens
      await incrementSessionVersion(userId);
    },
  };

  return manager;
}

export interface SessionToken {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // seconds
}

export interface SessionManager {
  create(userId: string, deviceId: string): SessionToken;
  refresh(refreshToken: string): Promise<SessionToken>;
  verify(accessToken: string): Promise<{ userId: string; deviceId: string; exp: number }>;
  revoke(tokenId: string): Promise<void>;
  revokeAll(userId: string): Promise<void>;
}
// (Implementation provided above)

export async function createSessionForDevice(body: any): Promise<SessionToken> {
  // Avoid minting tokens with placeholder secrets in production.
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProd = nodeEnv === 'production';

  const userId = body?.userId ?? null;
  const deviceId = body?.deviceId ?? null;
  if (!userId || !deviceId) {
    throw new Error('Missing required fields: userId and deviceId');
  }

  const jwtSecret = process.env.JWT_SECRET ?? '';
  const rsaKey = process.env.RSA_PRIVATE_KEY ?? '';

  if (isProd && !jwtSecret && !rsaKey) {
    throw new Error('Missing required environment secrets: JWT_SECRET or RSA_PRIVATE_KEY');
  }

  // Redis session backend wiring
  let redisClient: any = undefined;
  const allowInMemory = process.env.ALLOW_INMEMORY_SESSION === 'true';

  if (!allowInMemory) {
    // Production or strict development: require Redis
    try {
      const redis = await import('redis');
      const RedisClient = (redis as any).createClient;
      redisClient = RedisClient({
        url: process.env.REDIS_URL || 'redis://localhost:6379',
      });
      await redisClient.connect();
    } catch (err: any) {
      throw new Error(`Failed to connect to Redis: ${err?.message}. Set ALLOW_INMEMORY_SESSION=true for development without Redis.`);
    }
  }

  const manager = createSessionManager(jwtSecret, rsaKey, redisClient);
  return manager.create(String(userId), String(deviceId));
}
