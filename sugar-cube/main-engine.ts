/**
 * Sugar Cube Main Engine Server
 * Fastify HTTP + WebSocket server
 * Runs on Oracle Cloud Mumbai
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

export interface MainEngineConfig {
  port: number;
  host: string; // 127.0.0.1 only
  version: string;
  environment: string;
}

async function tryImport<T = any>(p: string): Promise<T | null> {
  try {
    return (await import(p)) as unknown as T;
  } catch (_) {
    return null;
  }
}

export async function createMainEngine(config: MainEngineConfig): Promise<FastifyInstance> {
  const FastifyPkg = await tryImport('fastify');
  if (!FastifyPkg) throw new Error('Fastify is not installed. Please install fastify before starting the Main Engine.');
  const Fastify = (FastifyPkg as any).default ?? FastifyPkg;
  const fastify = Fastify({ logger: true });

  // Health endpoint
  fastify.get('/health', async () => {
    return {
      status: 'ok',
      version: config.version,
      env: config.environment,
      uptimeSeconds: Math.floor(process.uptime()),
    };
  });

  // Metrics endpoint (Prometheus) - best-effort dynamic import
  (async () => {
    try {
      const prom = await tryImport('prom-client');
      if (prom) {
        const client = (prom as any);
        client.collectDefaultMetrics?.({ timeout: 5000 });
        fastify.get('/metrics', async (_req: FastifyRequest, reply: FastifyReply) => {
          try {
            const metrics = await client.register.metrics();
            reply.type('text/plain; version=0.0.4').send(metrics);
          } catch (err: any) {
            reply.status(500).send('metrics error');
          }
        });
        console.log('   ✓ Prometheus metrics endpoint enabled at /metrics');
      }
    } catch (err) {
      // ignore if prom-client is not installed
    }
  })();

  // Auth/connect - delegates to security/session if implemented
  fastify.post('/auth/connect', async (req: FastifyRequest, reply: FastifyReply) => {
    // Expect body: { deviceId, clientInfo, hmac? }
    const sessionModule = await tryImport('./security/session');
    if (!sessionModule || typeof (sessionModule as any).createSessionForDevice !== 'function') {
      return reply.status(503).send({ error: 'Security core not available. Implement hand-written security modules under sugar-cube/security.' });
    }
    try {
      const body = (req as any).body ?? {};
      const result = await (sessionModule as any).createSessionForDevice(body);
      return reply.send(result);
    } catch (err: any) {
      return reply.status(400).send({ error: err && err.message });
    }
  });

  // Fuel endpoints delegate to fuel module when available
  const fuelModule = await tryImport('./fuel/calculator');

  fastify.post('/fuel/check', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!fuelModule || typeof (fuelModule as any).getBalance !== 'function') {
      return reply.status(503).send({ error: 'Fuel subsystem not available.' });
    }
    try {
      const user = (req as any).user ?? null;
      const resp = await (fuelModule as any).getBalance(user);
      return reply.send(resp);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/fuel/reserve', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!fuelModule || typeof (fuelModule as any).reserve !== 'function') {
      return reply.status(503).send({ error: 'Fuel subsystem not available.' });
    }
    try {
      const body = (req as any).body ?? {};
      const res = await (fuelModule as any).reserve(body);
      return reply.send(res);
    } catch (err: any) {
      return reply.status(400).send({ error: err && err.message });
    }
  });

  // Payments and marketplace endpoints: require respective modules
  fastify.post('/payments/create-order', async (req: FastifyRequest, reply: FastifyReply) => {
    const payments = await tryImport('./payments/razorpay');
    if (!payments || typeof (payments as any).createOrder !== 'function') {
      return reply.status(503).send({ error: 'Payments subsystem not available.' });
    }
    try {
      const body = (req as any).body ?? {};
      const resp = await (payments as any).createOrder(body);
      return reply.send(resp);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Simple git commit endpoint (delegates to sugargit)
  fastify.post('/git/commit', async (req: FastifyRequest, reply: FastifyReply) => {
    const git = await tryImport('./git/sugargit/ai-commits');
    if (!git || typeof (git as any).autoCommit !== 'function') {
      return reply.status(503).send({ error: 'SugarGit subsystem not available.' });
    }
    try {
      const body = (req as any).body ?? {};
      const resp = await (git as any).autoCommit(body);
      return reply.send(resp);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // WebSocket mount note: leave WebSocket wiring to a dedicated module (no placeholder here)

  console.log(`✓ Main Engine initialized on http://${config.host}:${config.port}`);
  return fastify as FastifyInstance;
}

export async function startMainEngine(engine: FastifyInstance, port: number): Promise<void> {
  try {
    await engine.listen({ port, host: '127.0.0.1' } as any);
    console.log(`🚀 Main Engine listening on 127.0.0.1:${port}`);
  } catch (err: any) {
    console.error('❌ Failed to start Main Engine:', err && err.message);
    throw err;
  }
}

export async function stopMainEngine(engine: FastifyInstance): Promise<void> {
  try {
    await engine.close();
    console.log('✓ Main Engine stopped');
  } catch (err: any) {
    console.error('❌ Error while stopping Main Engine:', err && err.message);
    throw err;
  }
}
