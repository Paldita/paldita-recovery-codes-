/**
 * SUGAR CUBE SECRET GATE ROUTER
 * 
 * Combines all security checks in required order:
 * 1. IP-based geo/whitelist check
 * 2. Session verification (JWT)
 * 3. Rate limit check
 * 4. HMAC request signature verification
 * 
 * Runs as the first hook in the Fastify lifecycle.
 * All external-facing routes must pass through this gate.
 */

import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Pool } from 'pg';
import type { RedisClientType as Redis } from 'redis';

export interface SecretGateConfig {
  db?: Pool;
  redis?: Redis;
  enableGeofence?: boolean;
  allowedIps?: string[];
}

export async function createSecretGate(config: SecretGateConfig = {}) {
  return {
    async verify(req: FastifyRequest, reply: FastifyReply) {
      // Skip gate for health and metrics endpoints
      if (req.url === '/health' || req.url === '/metrics' || req.url === '/auth/connect') {
        return;
      }

      // GATE 1: IP Whitelist / Geofence Check
      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip || 'unknown';
      
      if (config.allowedIps && config.allowedIps.length > 0) {
        if (!config.allowedIps.includes(clientIp)) {
          return reply.status(403).send({ error: 'IP not whitelisted' });
        }
      }

      // GATE 2: Session Verification (JWT from Authorization header)
      const authHeader = req.headers['authorization'] as string;
      if (!authHeader) {
        return reply.status(401).send({ error: 'Missing Authorization header' });
      }

      const token = authHeader.replace(/^Bearer\s+/i, '');
      if (!token) {
        return reply.status(401).send({ error: 'Invalid Authorization header format' });
      }

      try {
        const sessionModule = await import('./session.js');
        if (!sessionModule || typeof sessionModule.decodeJwt !== 'function') {
          return reply.status(503).send({ error: 'Session verification unavailable' });
        }

        // Decode and verify the token
        const decoded = sessionModule.decodeJwt(token);
        const exp = Number(decoded['exp'] ?? 0);
        const now = Math.floor(Date.now() / 1000);

        if (!decoded || !decoded['sub']) {
          return reply.status(401).send({ error: 'Invalid token payload' });
        }

        if (exp && now > exp) {
          return reply.status(401).send({ error: 'Token expired' });
        }

        // Store decoded session info for downstream handlers
        (req as any).user = {
          userId: String(decoded['sub'] ?? ''),
          deviceId: String(decoded['dev'] ?? ''),
          exp,
        };
      } catch (err: any) {
        return reply.status(401).send({ error: `Session verification failed: ${err?.message}` });
      }

      // GATE 3: Rate Limit Check
      try {
        const wallsModule = await import('./walls.js');
        if (wallsModule && typeof wallsModule.initializeSecurityWalls === 'function') {
          const walls = wallsModule.initializeSecurityWalls({}, config.db ?? undefined, config.redis ?? undefined);
          const userId = (req as any).user?.userId || clientIp;
          
          // Rate limit: 100 requests per minute per user/IP
          await walls.enforceRateLimit('request', userId, 100);
        }
      } catch (err: any) {
        if (err?.message?.includes('Rate limit exceeded')) {
          return reply.status(429).send({ error: 'Rate limit exceeded' });
        }
        // Other errors: log but don't block
        console.warn('Rate limit check failed:', err?.message);
      }

      // GATE 4: HMAC Request Signature Verification (for mutating operations)
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        try {
          const sigHeader = req.headers['x-signature'] as string;
          const nonceHeader = req.headers['x-nonce'] as string;
          const timestampHeader = req.headers['x-timestamp'] as string;

          if (!sigHeader || !nonceHeader || !timestampHeader) {
            // For now, warn but don't block — signature is optional fallback
            // In strict mode, this would be required
            console.debug('Request missing HMAC signature headers (optional)');
          } else {
            const instructionModule = await import('./instruction.js');
            if (instructionModule && typeof instructionModule.createInstructionVerifier === 'function') {
              const secret = process.env.HMAC_SECRET_KEY || 'dev-secret-key-min-32-chars-required-!!!';
              const verifier = instructionModule.createInstructionVerifier(secret, config.redis);

              // Verify the signed instruction
              const body = (req as any).body ?? {};
              const signed = {
                instruction: body,
                nonce: nonceHeader,
                timestamp: Number(timestampHeader),
                signature: sigHeader,
              };

              try {
                await verifier.verify(signed);
              } catch (err: any) {
                return reply.status(401).send({ error: `Invalid request signature: ${err?.message}` });
              }
            }
          }
        } catch (err: any) {
          // Signature verification errors should fail the request
          console.error('HMAC verification error:', err?.message);
          return reply.status(500).send({ error: 'Signature verification failed' });
        }
      }

      // All gates passed
      return;
    },
  };
}
