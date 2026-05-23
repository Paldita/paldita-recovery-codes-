/**
 * Sugar Cube Main Engine Server
 * Fastify HTTP + WebSocket server
 * Runs on Oracle Cloud Mumbai
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import type { AdapterRegistry } from './adapters/factory.js';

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

export async function createMainEngine(config: MainEngineConfig, adapters?: AdapterRegistry): Promise<FastifyInstance> {
  const FastifyPkg = await tryImport('fastify');
  if (!FastifyPkg) throw new Error('Fastify is not installed. Please install fastify before starting the Main Engine.');
  const Fastify = (FastifyPkg as any).default ?? FastifyPkg;
  const fastify = Fastify({ logger: true });

  fastify.addHook('preHandler', async (req: FastifyRequest) => {
    (req as any).adapters = adapters ?? null;
  });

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

  // Adapter Endpoints
  // OpenClaw memory sync and search
  fastify.post('/adapters/openclaw/sync', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const adapters = (req as any).adapters;
      if (!adapters?.openclaw) {
        return reply.status(503).send({ error: 'OpenClaw adapter not available' });
      }
      const { userId, projectId, extraPaths } = body;
      const count = await adapters.openclaw.syncMemory(userId, projectId ?? null, extraPaths);
      return reply.send({ success: true, syncedChunks: count });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/adapters/openclaw/search', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const adapters = (req as any).adapters;
      if (!adapters?.openclaw) {
        return reply.status(503).send({ error: 'OpenClaw adapter not available' });
      }
      const { userId, projectId, query, topK } = body;
      const results = await adapters.openclaw.search(userId, projectId ?? null, query, topK ?? 5);
      return reply.send({ results });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Paperclip issue management
  fastify.get('/adapters/paperclip/issues', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const adapters = (req as any).adapters;
      if (!adapters?.paperclip) {
        return reply.status(503).send({ error: 'Paperclip adapter not available' });
      }
      const issues = await adapters.paperclip.listIssues();
      return reply.send({ issues });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/adapters/paperclip/issues', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const adapters = (req as any).adapters;
      if (!adapters?.paperclip) {
        return reply.status(503).send({ error: 'Paperclip adapter not available' });
      }
      const { title, description } = body;
      const issue = await adapters.paperclip.createIssue(title, description);
      return reply.status(201).send(issue);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Ruflo task coordination
  fastify.get('/adapters/ruflo/tasks', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const adapters = (req as any).adapters;
      if (!adapters?.ruflo) {
        return reply.status(503).send({ error: 'Ruflo adapter not available' });
      }
      const tasks = adapters.ruflo.listTasks();
      return reply.send({ tasks });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/adapters/ruflo/tasks', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const adapters = (req as any).adapters;
      if (!adapters?.ruflo) {
        return reply.status(503).send({ error: 'Ruflo adapter not available' });
      }
      const { title, description } = body;
      const task = adapters.ruflo.submitTask(title, description);
      return reply.status(201).send(task);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.patch('/adapters/ruflo/tasks/:id', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = (req as any).params ?? {};
      const body = (req as any).body ?? {};
      const adapters = (req as any).adapters;
      if (!adapters?.ruflo) {
        return reply.status(503).send({ error: 'Ruflo adapter not available' });
      }
      const { assignee, status } = body;
      let task = adapters.ruflo.getTask(id);
      if (assignee) task = adapters.ruflo.assignTask(id, assignee);
      if (status) task = adapters.ruflo.updateTaskStatus(id, status);
      return reply.send(task);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // ClaudeCode session memory
  fastify.post('/adapters/claude-code/sessions/:sessionId/memory', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const { sessionId } = (req as any).params ?? {};
      const body = (req as any).body ?? {};
      const adapters = (req as any).adapters;
      if (!adapters?.claudeCode) {
        return reply.status(503).send({ error: 'ClaudeCode adapter not available' });
      }
      const { type, content } = body;
      const memory = await adapters.claudeCode.storeMemory(sessionId, type, content);
      return reply.status(201).send(memory);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.get('/adapters/claude-code/sessions/:sessionId/memory', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const { sessionId } = (req as any).params ?? {};
      const query = (req as any).query ?? {};
      const adapters = (req as any).adapters;
      if (!adapters?.claudeCode) {
        return reply.status(503).send({ error: 'ClaudeCode adapter not available' });
      }
      const memories = await adapters.claudeCode.queryMemories(sessionId, query.type);
      return reply.send({ memories });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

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
