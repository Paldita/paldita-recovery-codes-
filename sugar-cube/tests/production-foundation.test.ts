import { describe, expect, it } from 'vitest';
import { createRuntimeHealthProbe, createRuntimeHealthServer, validateRequiredSecrets } from '../operations/production-foundation.js';

describe('production foundation helpers', () => {
  it('accepts a complete production secret set', () => {
    const result = validateRequiredSecrets({
      jwtSecret: 'super-secret-jwt',
      databaseUrl: 'postgresql://user:pass@localhost:5432/sugarcube',
      redisUrl: 'redis://localhost:6379',
      infisicalToken: 'token-123',
      infisicalProjectId: 'proj-123',
      marketplaceApiKey: 'mkp-123',
      voiceApiKey: 'voice-123',
      gitProviderToken: 'git-123',
    });

    expect(result.ok).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it('rejects missing values and reports them clearly', () => {
    const result = validateRequiredSecrets({
      jwtSecret: '',
      databaseUrl: 'postgresql://user:pass@localhost:5432/sugarcube',
      redisUrl: '',
    });

    expect(result.ok).toBe(false);
    expect(result.missing).toContain('JWT_SECRET');
    expect(result.missing).toContain('REDIS_URL');
  });

  it('builds a health probe that reports a ready state', () => {
    const probe = createRuntimeHealthProbe({
      ready: true,
      checks: {
        postgres: true,
        redis: true,
        infisical: true,
      },
      version: '1.2.3',
    });

    expect(probe.ready).toBe(true);
    expect(probe.checks.postgres).toBe(true);
    expect(probe.version).toBe('1.2.3');
  });

  it('serves the runtime health endpoints over HTTP', async () => {
    const server = createRuntimeHealthServer({
      probe: () => createRuntimeHealthProbe({
        ready: true,
        checks: { postgres: true, redis: true },
        version: '1.2.3',
      }),
      host: '127.0.0.1',
      port: 0,
    });

    await server.start();
    const address = server.server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Health server did not bind to a TCP port');
    }

    try {
      const liveResponse = await fetch(`http://127.0.0.1:${address.port}/health/live`);
      expect(liveResponse.status).toBe(200);
      const livePayload = await liveResponse.json() as { status: string };
      expect(livePayload.status).toBe('alive');

      const readyResponse = await fetch(`http://127.0.0.1:${address.port}/health`);
      expect(readyResponse.status).toBe(200);
      const readyPayload = await readyResponse.json() as { status: string };
      expect(readyPayload.status).toBe('alive');
    } finally {
      await server.stop();
    }
  });
});
