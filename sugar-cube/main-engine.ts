/**
 * Sugar Cube Main Engine Server
 * Fastify HTTP + WebSocket server
 * Runs on Oracle Cloud Mumbai
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
// NOTE: we no longer use AdapterRegistry indirection; runtime injects concrete implementations
import { sessionMemoryService } from './memory/session-memory.js';
import { createSecretGate } from './security/secret-gate.js';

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

  // Initialize secret gate (GATE 1: IP/Session/Rate Limit/HMAC checks)
  const secretGate = await createSecretGate({
    enableGeofence: process.env.ENABLE_GEOFENCE === 'true',
    allowedIps: process.env.ALLOWED_IPS ? process.env.ALLOWED_IPS.split(',') : undefined,
  });

  // Register secret gate as FIRST hook in lifecycle (before all others)
  fastify.addHook('preHandler', secretGate.verify);

  fastify.addHook('preHandler', async (req: FastifyRequest) => {
    // Expose concrete implementations if provided (runtime initializes these)
    const runtime = (global as any).__sugarcube_runtime ?? null;
    (req as any).openclaw = runtime?.openclaw ?? null;
    (req as any).claude = runtime?.claude ?? null;
    (req as any).paperclip = runtime?.paperclip ?? null;
    (req as any).ruflo = runtime?.ruflo ?? null;

    // Pipeline adapters
    (req as any).otx = runtime?.otx ?? null;
    (req as any).ghidra = runtime?.ghidra ?? null;
    (req as any).godot = runtime?.godot ?? null;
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
      const user = (req as any).user?.userId ?? null;
      if (!user) {
        return reply.status(401).send({ error: 'User not authenticated' });
      }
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
      const user = (req as any).user?.userId ?? null;
      if (!user) {
        return reply.status(401).send({ error: 'User not authenticated' });
      }
      const body = (req as any).body ?? {};
      const res = await (fuelModule as any).reserve({
        userId: user,
        ...body,
      });
      return reply.send(res);
    } catch (err: any) {
      return reply.status(400).send({ error: err && err.message });
    }
  });

  // Fuel commit endpoint (after operation succeeds)
  fastify.post('/fuel/commit', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!fuelModule || typeof (fuelModule as any).commitTx !== 'function') {
      return reply.status(503).send({ error: 'Fuel subsystem not available.' });
    }
    try {
      const body = (req as any).body ?? {};
      const { txId } = body;
      if (!txId) {
        return reply.status(400).send({ error: 'Missing txId' });
      }
      const res = await (fuelModule as any).commitTx(txId);
      return reply.send(res);
    } catch (err: any) {
      return reply.status(400).send({ error: err && err.message });
    }
  });

  // Fuel release endpoint (on error, refund the fuel)
  fastify.post('/fuel/release', async (req: FastifyRequest, reply: FastifyReply) => {
    if (!fuelModule || typeof (fuelModule as any).releaseTx !== 'function') {
      return reply.status(503).send({ error: 'Fuel subsystem not available.' });
    }
    try {
      const body = (req as any).body ?? {};
      const { txId } = body;
      if (!txId) {
        return reply.status(400).send({ error: 'Missing txId' });
      }
      const res = await (fuelModule as any).releaseTx(txId);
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
      const openclaw = (req as any).openclaw;
      if (!openclaw) {
        return reply.status(503).send({ error: 'OpenClaw implementation not available' });
      }
      const { userId, projectId, extraPaths } = body;
      const count = await openclaw.syncMemory(userId, projectId ?? null, extraPaths);
      return reply.send({ success: true, syncedChunks: count });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/adapters/openclaw/search', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const openclaw = (req as any).openclaw;
      if (!openclaw) {
        return reply.status(503).send({ error: 'OpenClaw implementation not available' });
      }
      const { userId, projectId, query, topK } = body;
      const results = await openclaw.search(userId, projectId ?? null, query, topK ?? 5);
      return reply.send({ results });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Paperclip issue management
  fastify.get('/adapters/paperclip/issues', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const paperclip = (req as any).paperclip ?? null;
      if (!paperclip) {
        return reply.status(503).send({ error: 'Paperclip implementation not available' });
      }
      const issues = await paperclip.listIssues();
      return reply.send({ issues });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/adapters/paperclip/issues', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const paperclip = (req as any).paperclip ?? null;
      if (!paperclip) {
        return reply.status(503).send({ error: 'Paperclip implementation not available' });
      }
      const { title, description } = body;
      const issue = await paperclip.createIssue(title, description);
      return reply.status(201).send(issue);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Ruflo task coordination
  fastify.get('/adapters/ruflo/tasks', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const ruflo = (req as any).ruflo ?? null;
      if (!ruflo) {
        return reply.status(503).send({ error: 'Ruflo implementation not available' });
      }
      const tasks = ruflo.listTasks();
      return reply.send({ tasks });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/adapters/ruflo/tasks', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const ruflo = (req as any).ruflo ?? null;
      if (!ruflo) {
        return reply.status(503).send({ error: 'Ruflo implementation not available' });
      }
      const { title, description } = body;
      const task = ruflo.submitTask(title, description);
      return reply.status(201).send(task);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.patch('/adapters/ruflo/tasks/:id', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const { id } = (req as any).params ?? {};
      const body = (req as any).body ?? {};
      const ruflo = (req as any).ruflo ?? null;
      if (!ruflo) {
        return reply.status(503).send({ error: 'Ruflo implementation not available' });
      }
      const { assignee, status } = body;
      let task = ruflo.getTask(id);
      if (assignee) task = ruflo.assignTask(id, assignee);
      if (status) task = ruflo.updateTaskStatus(id, status);
      return reply.send(task);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Native Claude-style session memory
  fastify.post('/adapters/claude-code/sessions/:sessionId/memory', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const { sessionId } = (req as any).params ?? {};
      const body = (req as any).body ?? {};
      const { type, content } = body;
      const memory = await sessionMemoryService.store(sessionId, type, content);
      return reply.status(201).send(memory);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.get('/adapters/claude-code/sessions/:sessionId/memory', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const { sessionId } = (req as any).params ?? {};
      const query = (req as any).query ?? {};
      const memories = await sessionMemoryService.query(sessionId, query.type);
      return reply.send({ memories });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Pipeline Adapter Routes (OTX -> Ghidra -> Godot state)
  fastify.post('/adapters/otx/lookup', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const otx = (req as any).otx ?? null;
      const godot = (req as any).godot ?? null;

      if (!otx) return reply.status(503).send({ error: 'OTX implementation not available' });

      const result = await otx.execute({
        indicatorType: body.indicatorType,
        indicatorValue: body.indicatorValue,
      });

      if (result?.success === true) {
        await godot?.execute?.({
          action: 'publishStatus',
          payload: { currentStatus: `OTX pulses detected: ${result.data?.pulses_detected ?? 0}` },
        });
      }

      return reply.send(result);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  fastify.post('/adapters/ghidra/analyze', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const ghidra = (req as any).ghidra ?? null;
      const godot = (req as any).godot ?? null;

      if (!ghidra) return reply.status(503).send({ error: 'Ghidra implementation not available' });
      if (!godot) return reply.status(503).send({ error: 'Godot state adapter not available' });

      await godot.execute({
        action: 'publishStatus',
        payload: { currentStatus: 'Spawning Ghidra headless analyzer...' },
      });

      const result = await ghidra.execute({
        binaryName: body.binaryName,
        // allow optional overrides
        callbackUrl: body.callbackUrl,
        binariesDir: body.binariesDir,
        scriptPath: body.scriptPath,
        timeoutMs: body.timeoutMs,
      });

      return reply.send(result);
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Called by Ghidra bridge script as webhook when analysis completes
  fastify.post('/adapters/ghidra/callback', async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const body = (req as any).body ?? {};
      const godot = (req as any).godot ?? null;

      if (!godot) return reply.status(503).send({ error: 'Godot state adapter not available' });

      const functionsExtracted = body.functionsExtracted ?? [];
      await godot.execute({
        action: 'publishGhidraResult',
        payload: { extractedFunctions: functionsExtracted },
      });

      return reply.send({ confirmation: 'Callback processed by Main Engine.' });
    } catch (err: any) {
      return reply.status(500).send({ error: err && err.message });
    }
  });

  // Godot-side polling endpoint
  fastify.get('/adapters/pipeline/status', async (_req: FastifyRequest, reply: FastifyReply) => {
    try {
      const runtime = (global as any).__sugarcube_runtime ?? null;
      const godot = runtime?.godot ?? null;
      if (!godot) return reply.status(503).send({ error: 'Godot state adapter not available' });

      // Prefer direct getState(), fallback to execute({action:'getState'})
      const state =
        typeof godot.getState === 'function'
          ? godot.getState()
          : (await godot.execute({ action: 'getState' }))?.data;

      return reply.send(state);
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
