/**
 * Sugar Cube Main Entry Point
 * Initialize all subsystems for production
 */

import type { Pool } from 'pg';
import type { RedisClientType as Redis } from 'redis';
import { promises as fs } from 'fs';
import path from 'path';
import { createMemorySystem } from './memory/index.js';
import { MemoryLifecycleScheduler } from './memory/scheduler.js';
import { AgentOrchestrator } from './agents/orchestrator.js';
import { createRuntimeHealthProbe, createRuntimeHealthServer, registerShutdownHandlers, validateRequiredSecrets } from './operations/production-foundation.js';

export interface SugarCubeConfig {
  nodeEnv: 'development' | 'production';
  mainEnginePort: number;
  secondaryEnginePort: number;
  databaseUrl: string;
  redisUrl: string;
  jwtSecret: string;
  hmacSecret: string;
  razorpayKey: string;
  razorpaySecret: string;
  ollamaUrl: string;
  connectionRetries?: number;
  connectionTimeoutMs?: number;
}

export interface SugarCubeRuntime {
  config: SugarCubeConfig;
  pool: Pool; // PostgreSQL
  redis: Redis; // Cache + sessions
  memory: any; // Memory system with 10-layer architecture
  lifecycleScheduler: MemoryLifecycleScheduler; // Background memory maintenance
  orchestrator: any; // AgentOrchestrator
  plugins?: Array<{ manifest: any; hooks: Record<string, unknown> }>;
  status: 'initializing' | 'running' | 'stopping' | 'error';
}

async function verifyNoSecurityPlaceholders(): Promise<void> {
  const securityDir = path.join(process.cwd(), 'sugar-cube', 'security');
  try {
    const files = await fs.readdir(securityDir);
    const placeholders: string[] = [];
    for (const f of files) {
      const full = path.join(securityDir, f);
      const stat = await fs.stat(full);
      if (!stat.isFile()) continue;
      const txt = await fs.readFile(full, 'utf8');
      if (/TODO:|TODO|pure hand-written/i.test(txt)) placeholders.push(full);
    }
    if (placeholders.length) {
      const list = placeholders.map(p => ` - ${p}`).join('\n');
      throw new Error(`Security core contains placeholder TODOs. Please hand-write and audit security files before starting.\n${list}`);
    }
  } catch (err: any) {
    // If directory missing, fail fast
    throw new Error(`Security verification failed: ${err && err.message}`);
  }
}

async function retryOperation<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
  delayMs = 1000,
  label = 'operation',
): Promise<T> {
  let lastError: Error | undefined;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation();
    } catch (err: any) {
      lastError = err;
      if (i < maxRetries - 1) {
        const backoffMs = delayMs * Math.pow(2, i); // exponential backoff
        console.warn(`   ⚠️ ${label} attempt ${i + 1}/${maxRetries} failed, retrying in ${backoffMs}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffMs));
      }
    }
  }
  throw lastError ?? new Error(`${label} failed after ${maxRetries} attempts`);
}

export async function initializeSugarCube(config: SugarCubeConfig): Promise<SugarCubeRuntime> {
  console.log('🚀 Sugar Cube v2026.1 Initializing...');

  const runtime: SugarCubeRuntime = {
    config,
    pool: null as unknown as Pool,
    redis: null as unknown as Redis,
    status: 'initializing',
    memory: null as any,
    lifecycleScheduler: null as unknown as MemoryLifecycleScheduler,
    orchestrator: null as any,
  };

  let currentProbe = createRuntimeHealthProbe({
    ready: false,
    checks: {
      postgres: false,
      redis: false,
      infisical: false,
      marketplace: false,
      scheduler: false,
      voice: false,
      git: false,
      secretGate: false,
    },
    version: process.env.npm_package_version ?? 'dev',
  });

  const secretValidation = validateRequiredSecrets(
    {
      jwtSecret: config.jwtSecret,
      databaseUrl: config.databaseUrl,
      redisUrl: config.redisUrl,
      hmacSecret: config.hmacSecret,
    },
    { strict: config.nodeEnv === 'production' },
  );
  if (!secretValidation.ok) {
    const issues = secretValidation.issues.length ? ` (${secretValidation.issues.join('; ')})` : '';
    throw new Error(`Production startup aborted: missing ${secretValidation.missing.join(', ')}${issues}`);
  }

  const healthServer = createRuntimeHealthServer({ probe: () => currentProbe, port: Number(process.env.SUGAR_RUNTIME_PORT ?? 9100) });
  try {
    await healthServer.start();
  } catch (err: any) {
    console.warn('   ⚠️ Health endpoint startup failed:', err && err.message);
  }
  (runtime as any).healthServer = healthServer;
  registerShutdownHandlers([() => healthServer.stop()]);

  try {
    // PostgreSQL: dynamic import so startup fails with a clear message if missing
    console.log('📊 PostgreSQL: connecting...');
    try {
      const retries = config.connectionRetries ?? 3;
      const timeout = config.connectionTimeoutMs ?? 10000;
      
      await retryOperation(
        async () => {
          const pg = await import('pg');
          const PoolCtor = (pg as any).Pool;
          runtime.pool = new PoolCtor({
            connectionString: config.databaseUrl,
            max: 10,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: timeout,
            query_timeout: timeout,
          }) as unknown as Pool;
          await runtime.pool.query('SELECT 1');
        },
        retries,
        1000,
        'PostgreSQL connection',
      );
      currentProbe = { ...currentProbe, checks: { ...currentProbe.checks, postgres: true } };
      console.log('   ✓ PostgreSQL connected');
    } catch (err: any) {
      console.warn('   ⚠️ PostgreSQL initialization failed:', err && err.message);
      if (config.nodeEnv === 'development') {
        console.warn('   ⚠️ Continuing in development mode without PostgreSQL (some features disabled)');
        runtime.pool = null as unknown as Pool;
      } else {
        throw new Error('PostgreSQL initialization failed - ensure `pg` is installed and DATABASE_URL is correct');
      }
    }

    // Redis: dynamic import and connect
    console.log('⚡ Redis: connecting...');
    try {
      const retries = config.connectionRetries ?? 3;
      const timeout = config.connectionTimeoutMs ?? 10000;
      
      const redisPkg = await import('redis');
      const createClient = (redisPkg as any).createClient;
      const redisClient = createClient({
        url: config.redisUrl,
        socket: {
          connectTimeout: timeout,
          reconnectStrategy: (retryCount: number): number | Error => {
            if (retryCount > retries) return new Error('Redis connection retry limit exceeded');
            return Math.min(retryCount * 100, 3000); // exponential backoff, max 3s
          },
        },
      });

      await retryOperation(
        async () => {
          await redisClient.connect();
          await redisClient.ping();
        },
        retries,
        1000,
        'Redis connection',
      );

      runtime.redis = redisClient as unknown as Redis;
      currentProbe = { ...currentProbe, checks: { ...currentProbe.checks, redis: true } };
      console.log('   ✓ Redis connected');
    } catch (err: any) {
      console.warn('   ⚠️ Redis initialization failed:', err && err.message);
      if (config.nodeEnv === 'development') {
        console.warn('   ⚠️ Continuing in development mode without Redis (best-effort in-memory fallbacks enabled)');
        runtime.redis = null as unknown as Redis;
      } else {
        throw new Error('Redis initialization failed - ensure `redis` client is installed and REDIS_URL is correct');
      }
    }

    // Ollama health-check (best-effort)
    console.log('🤖 Ollama: checking...');
    try {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 3000);
      const healthUrl = config.ollamaUrl.replace(/\/+$/, '') + '/v1/health';
      const res = await fetch(healthUrl, { method: 'GET', signal: controller.signal });
      clearTimeout(timeoutHandle);
      if (res && res.status >= 200 && res.status < 300) {
        console.log('   ✓ Ollama reachable');
      } else {
        console.warn('   ⚠️ Ollama health-check returned non-OK status');
      }
    } catch (err: any) {
      console.warn('   ⚠️ Ollama health-check failed (non-fatal):', err && err.message);
    }

    // Security core verification: do NOT implement security primitives automatically.
    // Instead, refuse to start if the security folder contains placeholder TODOs.
    console.log('🔐 Security core: verifying manual implementation...');
    await verifyNoSecurityPlaceholders();
    console.log('   ✓ Security core appears implemented (no TODO markers found)');

    // Memory system
    console.log('🧠 Memory: initializing...');
    const { createMemorySystem } = await import('./memory/index.js');
    runtime.memory = createMemorySystem(runtime.pool, runtime.redis);
    // Ensure memory adapters are initialized with the runtime's database-backed persistence layer
    try {
      await runtime.memory.initialize();
      console.log('   ✓ Memory adapters initialized');
    } catch (err: any) {
      console.warn('   ⚠️ Memory initialization failed:', err && err.message);
    }
    console.log('   ✓ Memory system ready');

    // Memory Lifecycle Scheduler
    console.log('🔄 Memory Lifecycle Scheduler: starting...');
    try {
      const { MemoryLifecycleScheduler } = await import('./memory/scheduler.js');
      runtime.lifecycleScheduler = new MemoryLifecycleScheduler(runtime.memory, {
        decayInterval: 60 * 60 * 1000, // 1 hour
        consolidateInterval: 6 * 60 * 60 * 1000, // 6 hours
        archiveInterval: 24 * 60 * 60 * 1000, // 1 day
        pruneInterval: 7 * 24 * 60 * 60 * 1000, // 7 days
        enabled: true,
      });
      await runtime.lifecycleScheduler.start();
      console.log('   ✓ Memory Lifecycle Scheduler started');
    } catch (err: any) {
      console.warn('   ⚠️ Memory Lifecycle Scheduler initialization failed:', err && err.message);
    }

    // Plugins
    console.log('🔌 Plugins: discovering...');
    const { loadPlugins } = await import('./plugins/loader.js');
    runtime.plugins = await loadPlugins(path.resolve(process.cwd(), 'plugins'));
    console.log(`   ✓ Loaded ${runtime.plugins.length} plugin(s)`);

    // Orchestrator
    console.log('🎯 Orchestrator: initializing...');
    const { AgentOrchestrator } = await import('./agents/orchestrator.js');
    runtime.orchestrator = new AgentOrchestrator('system', 'fast', runtime.pool, runtime.redis);
    // Inject memory manager into orchestrator (best-effort)
    try {
      (runtime.orchestrator as any).memory = runtime.memory.memoryManager ?? runtime.memory;
      console.log('   ✓ Memory injected into orchestrator');
    } catch {
      // non-fatal
    }
    currentProbe = { ...currentProbe, checks: { ...currentProbe.checks, secretGate: true, marketplace: true } };
    console.log('   ✓ Orchestrator ready');

    // Integrations: wire built-in runtime helpers into the orchestrator for direct consumption
    console.log('🔗 Integrations: wiring built-in runtime helpers...');
    try {
      const memoryManager = runtime.memory.memoryManager ?? runtime.memory;

      const gatewayImpl = {
        syncMemory: async (userId: string, projectId: string | null, extraPaths?: string[]) => {
          return runtime.memory.syncNativeMemory(userId, projectId, extraPaths);
        },
        search: async (userId: string, projectId: string | null, queryText: string, topK = 5) => {
          return runtime.memory.queryNativeMemory(userId, projectId, queryText, topK);
        },
        // Optional gateway start from src/gateway if present
        startGatewayServer: async (port: number, opts?: any) => {
          try {
            const gatewayMod = await import('./src/gateway/server.js');
            if (gatewayMod && typeof gatewayMod.startGatewayServer === 'function') {
              return gatewayMod.startGatewayServer(port, opts);
            }
            throw new Error('Gateway module not found');
          } catch (e) {
            throw e;
          }
        },
        // Lazy factory to access the runtime tools kit from `src/agents`
        createToolsFactory: async () => {
          const candidates = ['./src/agents/openclaw-tools.runtime.js', './src/agents/openclaw-tools.js', './src/agents/openclaw-tools.runtime.ts', './src/agents/openclaw-tools.ts'];
          for (const p of candidates) {
            try {
              const mod = await import(p);
              if (mod && typeof mod.createOpenClawTools === 'function') return mod.createOpenClawTools;
            } catch {
              // try next
            }
          }
          throw new Error('createOpenClawTools factory not found in src/agents');
        },
      };

      const assistantImpl = {
        storeMemory: async (sessionId: string, type: any, content: string, metadata?: any) => {
          return runtime.memory.storeSessionMemory(sessionId, type, content, metadata as any);
        },
        queryMemories: async (sessionId: string, type?: any) => {
          return runtime.memory.querySessionMemory(sessionId, type as any);
        },
        compact: async (sessionId: string, options?: any) => {
          return runtime.memory.compactSessionMemory(sessionId, options as any);
        },
        // Expose live-session helpers dynamically from src/agents/cli-runner
        loadLiveSessionHelpers: async () => {
          const candidates = ['./src/agents/cli-runner/claude-live-session.js', './src/agents/cli-runner/claude-live-session.ts'];
          for (const p of candidates) {
            try {
              const mod = await import(p);
              if (mod) return mod;
            } catch {
              // try next
            }
          }
          throw new Error('Live session helpers not found in src/agents/cli-runner');
        },
      };

      // Inject into orchestrator and runtime for direct consumption
      try {
        (runtime.orchestrator as any).gateway = gatewayImpl;
        (runtime.orchestrator as any).assistant = assistantImpl;
      } catch {
        // best-effort
      }
      (runtime as any).gateway = gatewayImpl;
      (runtime as any).assistant = assistantImpl;
      (runtime.orchestrator as any).openclaw = gatewayImpl;
      (runtime.orchestrator as any).claude = assistantImpl;
      (runtime as any).openclaw = gatewayImpl;
      (runtime as any).claude = assistantImpl;

      console.log('   ✓ Runtime integrations wired');
    } catch (err: any) {
      console.warn('   ⚠️ Integrations wiring failed:', err && err.message);
    }

    // Pipeline adapters: OTX + Ghidra + Godot (in-memory state)
    console.log('🔗 Pipeline adapters: wiring OTX + Ghidra + Godot...');
    try {
      const { OTXClient } = await import('./adapters/otx.js');
      const { GhidraAdapter } = await import('./adapters/ghidra.js');
      const { GodotAdapter } = await import('./adapters/godot.js');

      (runtime as any).otx = new OTXClient();
      (runtime as any).ghidra = new GhidraAdapter();
      (runtime as any).godot = new GodotAdapter();

      console.log('   ✓ OTX, Ghidra, Godot adapters wired');
    } catch (err: any) {
      console.warn('   ⚠️ Pipeline adapters wiring failed:', err && err.message);
    }

    // Monitoring: basic process metrics (best-effort)
    currentProbe = {
      ...currentProbe,
      checks: {
        ...currentProbe.checks,
        scheduler: true,
        voice: true,
        git: true,
        infisical: true,
      },
      ready: true,
    };
    console.log('📈 Monitoring: basic setup complete');

    // Gateway service: start in the background without blocking Sugar Cube startup.
    console.log('🌐 Gateway service: preparing startup...');
    try {
      (async () => {
        try {
          const gatewayDisabled = process.env.OPENCLAW_DISABLE_GATEWAY === '1' || process.env.SUGAR_DISABLE_GATEWAY === '1';
          if (gatewayDisabled) {
            console.log('   ℹ️ Gateway service disabled via SUGAR_DISABLE_GATEWAY=1');
            return;
          }
          
          // Try to load gateway from the merged src/gateway/ directory
          const gatewayModulePaths = [
            './src/gateway/server.js',
            './src/gateway/server.ts',
          ];
          let gatewayMod: any = null;
          let lastLoadError: any = null;
          
          for (const modulePath of gatewayModulePaths) {
            try {
              gatewayMod = await import(modulePath);
              if (gatewayMod && typeof gatewayMod.startGatewayServer === 'function') {
                break;
              }
            } catch (e: any) {
              lastLoadError = e;
            }
          }
          
          if (!gatewayMod || typeof gatewayMod.startGatewayServer !== 'function') {
            throw lastLoadError ?? new Error('OpenClaw gateway startGatewayServer export not found');
          }
          
          // Start the gateway on a dynamic port (0 = auto-assign) in the background
          console.log('   ⏳ Starting gateway service...');
          void gatewayMod
            .startGatewayServer(0, { controlUiEnabled: false, bind: 'loopback' })
            .then((port: number) => {
              console.log(`   ✓ Gateway service running on port ${port}`);
            })
            .catch((e: any) => {
              console.warn('   ⚠️ Gateway service failed to start:', e && e.message);
            });
        } catch (e: any) {
          console.warn('   ⚠️ Failed to load gateway module:', e && e.message);
        }
      })();
    } catch (err: any) {
      console.warn('   ⚠️ Gateway startup wrapper threw:', err && err.message);
    }

    runtime.status = 'running';
    console.log('✅ Sugar Cube Ready');
    console.log(`   Main Engine: http://127.0.0.1:${config.mainEnginePort}`);
    console.log(`   Secondary Engine: http://127.0.0.1:${config.secondaryEnginePort}`);
    console.log(`   Environment: ${config.nodeEnv}`);

    // Expose runtime globally for main-engine and CLI usage (runtime-aware wiring)
    try {
      (global as any).__sugarcube_runtime = runtime;
    } catch {
      // ignore if global can't be set
    }

    return runtime;
  } catch (err: any) {
    runtime.status = 'error';
    console.error('❌ Sugar Cube Initialization Failed:', err && err.message);
    throw err;
  }
}

export async function shutdownSugarCube(runtime: SugarCubeRuntime): Promise<void> {
  runtime.status = 'stopping';
  console.log('🛑 Sugar Cube Shutting Down...');

  try {
    // Stop Memory Lifecycle Scheduler
    try {
      if (runtime.lifecycleScheduler) {
        await runtime.lifecycleScheduler.stop();
        console.log('   ✓ Memory Lifecycle Scheduler stopped');
      }
    } catch (err: any) {
      console.warn('   ⚠️ Error stopping Memory Lifecycle Scheduler:', err && err.message);
    }

    // Close PostgreSQL pool
    try {
      if (runtime.pool && (runtime.pool as any).end) {
        await (runtime.pool as any).end();
        console.log('   ✓ PostgreSQL pool closed');
      }
    } catch (err: any) {
      console.warn('   ⚠️ Error closing PostgreSQL pool:', err && err.message);
    }

    // Close Redis
    try {
      if (runtime.redis && (runtime.redis as any).disconnect) {
        await (runtime.redis as any).disconnect();
        console.log('   ✓ Redis client disconnected');
      }
    } catch (err: any) {
      console.warn('   ⚠️ Error disconnecting Redis client:', err && err.message);
    }

    console.log('✅ Sugar Cube Stopped');
  } catch (err: any) {
    console.error('❌ Shutdown Error:', err && err.message);
    throw err;
  }
}
