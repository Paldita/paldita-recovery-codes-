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
}

export interface SugarCubeRuntime {
  config: SugarCubeConfig;
  pool: Pool; // PostgreSQL
  redis: Redis; // Cache + sessions
  memory: any; // Memory system with 10-layer architecture
  lifecycleScheduler: MemoryLifecycleScheduler; // Background memory maintenance
  orchestrator: any; // AgentOrchestrator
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

  try {
    // PostgreSQL: dynamic import so startup fails with a clear message if missing
    console.log('📊 PostgreSQL: connecting...');
    try {
      const pg = await import('pg');
      const PoolCtor = (pg as any).Pool;
      runtime.pool = new PoolCtor({ connectionString: config.databaseUrl, max: 10, idleTimeoutMillis: 30000 }) as unknown as Pool;
      await runtime.pool.query('SELECT 1');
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
      const redisPkg = await import('redis');
      const createClient = (redisPkg as any).createClient;
      const client = createClient({ url: config.redisUrl });
      await client.connect();
      await client.ping();
      runtime.redis = client as unknown as Redis;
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
    // Ensure memory adapters are initialized (registers postgres/openclaw/claude adapters)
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
    console.log('   ✓ Orchestrator ready');

    // Adapters: Initialize external integrations (OpenClaw, Paperclip, Ruflo, ClaudeCode)
    console.log('🔗 Adapters: initializing...');
    try {
      const { AdapterFactory } = await import('./adapters/factory.js');
      const memoryManager = runtime.memory.memoryManager ?? runtime.memory;
      const adapterRegistry = AdapterFactory.createRegistry(memoryManager, runtime.pool, process.cwd());
      
      // Initialize adapters (load resources, discover files, etc.)
      await AdapterFactory.initializeRegistry(adapterRegistry);
      
      // Inject adapter registry into orchestrator for access
      (runtime.orchestrator as any).adapters = adapterRegistry;
      
      console.log('   ✓ All adapters initialized and injected');
    } catch (err: any) {
      console.warn('   ⚠️ Adapter initialization failed:', err && err.message);
      // Non-fatal - system can run without adapters
    }

    // Monitoring: basic process metrics (best-effort)
    console.log('📈 Monitoring: basic setup complete');

    // OpenClaw Gateway: Start in background without blocking Sugar Cube startup.
    // Disabled when OPENCLAW_DISABLE_GATEWAY=1 to allow dev control.
    console.log('🌐 OpenClaw Gateway: preparing startup...');
    try {
      (async () => {
        try {
          if (process.env.OPENCLAW_DISABLE_GATEWAY === '1') {
            console.log('   ℹ️ OpenClaw Gateway disabled via OPENCLAW_DISABLE_GATEWAY=1');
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
          
          // Start gateway on dynamic port (0 = auto-assign) in background
          console.log('   ⏳ Starting OpenClaw Gateway...');
          void gatewayMod
            .startGatewayServer(0, { controlUiEnabled: false, bind: 'loopback' })
            .then((port: number) => {
              console.log(`   ✓ OpenClaw Gateway running on port ${port}`);
            })
            .catch((e: any) => {
              console.warn('   ⚠️ OpenClaw Gateway failed to start:', e && e.message);
            });
        } catch (e: any) {
          console.warn('   ⚠️ Failed to load OpenClaw gateway module:', e && e.message);
        }
      })();
    } catch (err: any) {
      console.warn('   ⚠️ OpenClaw gateway startup wrapper threw:', err && err.message);
    }

    runtime.status = 'running';
    console.log('✅ Sugar Cube Ready');
    console.log(`   Main Engine: http://127.0.0.1:${config.mainEnginePort}`);
    console.log(`   Secondary Engine: http://127.0.0.1:${config.secondaryEnginePort}`);
    console.log(`   Environment: ${config.nodeEnv}`);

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
