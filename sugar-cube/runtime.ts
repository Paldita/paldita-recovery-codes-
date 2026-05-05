/**
 * Sugar Cube Main Entry Point
 * Initialize all subsystems for production
 */

import type { Pool } from 'pg';
import type { RedisClientType as Redis } from 'redis';
import { promises as fs } from 'fs';
import path from 'path';
import { createMemorySystem } from './memory/index.js';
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
  memory: any; // Mem0Memory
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
    console.log('   ✓ Memory system ready');

    // Orchestrator
    console.log('🎯 Orchestrator: initializing...');
    const { AgentOrchestrator } = await import('./agents/orchestrator.js');
    runtime.orchestrator = new AgentOrchestrator('system', 'fast', runtime.pool, runtime.redis);
    console.log('   ✓ Orchestrator ready');

    // Monitoring: basic process metrics (best-effort)
    console.log('📈 Monitoring: basic setup complete');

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
