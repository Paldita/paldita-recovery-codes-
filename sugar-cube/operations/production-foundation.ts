import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { hostname } from 'node:os';
import process from 'node:process';

export type RequiredSecretKey =
  | 'jwtSecret'
  | 'databaseUrl'
  | 'redisUrl'
  | 'infisicalToken'
  | 'infisicalProjectId'
  | 'marketplaceApiKey'
  | 'voiceApiKey'
  | 'gitProviderToken'
  | 'hmacSecret';

export interface SecretValidationResult {
  ok: boolean;
  missing: string[];
  issues: string[];
}

export interface RuntimeHealthProbe {
  ready: boolean;
  startedAt: string;
  uptimeMs: number;
  version: string;
  hostname: string;
  checks: Record<string, boolean>;
  details: Record<string, string>;
}

export interface RuntimeHealthServer {
  server: ReturnType<typeof createServer>;
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

const REQUIRED_SECRETS: Array<{ key: string; getter: (value: Record<RequiredSecretKey, string | undefined>) => string | undefined }> = [
  { key: 'JWT_SECRET', getter: (value) => value.jwtSecret },
  { key: 'DATABASE_URL', getter: (value) => value.databaseUrl },
  { key: 'REDIS_URL', getter: (value) => value.redisUrl },
];

const WEAK_SECRET_PATTERNS = [/^secret$/i, /^(changeme|password|placeholder|test|development|your-secret|jwtsecret)$/i];

function normalizeSecret(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function validateSecretStrength(value: string | undefined, name: string): string[] {
  const normalized = normalizeSecret(value);
  const issues: string[] = [];
  if (!normalized) {
    issues.push(`${name} is required`);
    return issues;
  }
  if (normalized.length < 24) {
    issues.push(`${name} must be at least 24 characters`);
  }
  if (WEAK_SECRET_PATTERNS.some((pattern) => pattern.test(normalized))) {
    issues.push(`${name} uses a weak placeholder value`);
  }
  return issues;
}

export function validateRequiredSecrets(
  values: Partial<Record<RequiredSecretKey, string | undefined>>,
  options: { strict?: boolean } = {},
): SecretValidationResult {
  const normalized = values as Record<RequiredSecretKey, string | undefined>;
  const missing = REQUIRED_SECRETS.filter(({ getter }) => {
    const candidate = getter(normalized);
    return typeof candidate !== 'string' || candidate.trim().length === 0;
  }).map(({ key }) => key);

  const issues: string[] = [];
  if (options.strict) {
    issues.push(...validateSecretStrength(normalized.jwtSecret, 'JWT_SECRET'));
    issues.push(...validateSecretStrength(normalized.hmacSecret, 'HMAC_SECRET'));
  }

  return { ok: missing.length === 0 && issues.length === 0, missing, issues };
}

export function createRuntimeHealthProbe(params: {
  ready: boolean;
  checks: Record<string, boolean>;
  version?: string;
  details?: Record<string, string>;
}): RuntimeHealthProbe {
  return {
    ready: params.ready,
    startedAt: new Date().toISOString(),
    uptimeMs: process.uptime() * 1000,
    version: params.version ?? process.env.npm_package_version ?? 'dev',
    hostname: hostname(),
    checks: params.checks,
    details: params.details ?? {},
  };
}

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function buildMetricsText(probe: RuntimeHealthProbe): string {
  const mem = process.memoryUsage();
  return [
    '# HELP sugarcube_runtime_ready Whether the runtime is ready for serving traffic.',
    '# TYPE sugarcube_runtime_ready gauge',
    `sugarcube_runtime_ready{version="${probe.version}"} ${probe.ready ? 1 : 0}`,
    '# HELP sugarcube_runtime_uptime_seconds Process uptime in seconds.',
    '# TYPE sugarcube_runtime_uptime_seconds gauge',
    `sugarcube_runtime_uptime_seconds ${Math.floor(probe.uptimeMs / 1000)}`,
    '# HELP sugarcube_runtime_checks Whether a named dependency check passed.',
    '# TYPE sugarcube_runtime_checks gauge',
    ...Object.entries(probe.checks).map(([name, value]) => `sugarcube_runtime_checks{name="${name}"} ${value ? 1 : 0}`),
    '# HELP sugarcube_runtime_heap_used_bytes Resident heap usage in bytes.',
    '# TYPE sugarcube_runtime_heap_used_bytes gauge',
    `sugarcube_runtime_heap_used_bytes ${mem.heapUsed}`,
  ].join('\n');
}

export function createRuntimeHealthServer(params: {
  probe: () => RuntimeHealthProbe;
  port?: number;
  host?: string;
}): RuntimeHealthServer {
  const port = params.port ?? Number(process.env.SUGAR_RUNTIME_PORT ?? 9100);
  const host = params.host ?? '0.0.0.0';
  let server: ReturnType<typeof createServer> | null = null;

  const runtimeServer = createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
    const probe = params.probe();

    if (url.pathname === '/health' || url.pathname === '/health/live') {
      sendJson(res, 200, {
        status: 'alive',
        timestamp: new Date().toISOString(),
        ready: probe.ready,
        checks: probe.checks,
      });
      return;
    }

    if (url.pathname === '/health/ready') {
      sendJson(res, probe.ready ? 200 : 503, {
        status: probe.ready ? 'ready' : 'not-ready',
        probe,
      });
      return;
    }

    if (url.pathname === '/health/startup') {
      sendJson(res, probe.ready ? 200 : 503, {
        status: probe.ready ? 'started' : 'starting',
        probe,
      });
      return;
    }

    if (url.pathname === '/health/metrics') {
      res.writeHead(200, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' });
      res.end(buildMetricsText(probe));
      return;
    }

    sendJson(res, 404, { error: 'not-found' });
  });

  return {
    server: runtimeServer,
    start: () => new Promise<void>((resolve, reject) => {
      runtimeServer.once('error', reject);
      runtimeServer.listen(port, host, () => {
        runtimeServer.off('error', reject);
        resolve();
      });
    }),
    stop: () => new Promise<void>((resolve, reject) => {
      if (!runtimeServer.listening) {
        resolve();
        return;
      }
      runtimeServer.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    }),
  };
}

export function registerShutdownHandlers(handlers: Array<() => Promise<void> | void>): void {
  const shutdown = async (signal: NodeJS.Signals) => {
    console.log(`🛑 Received ${signal}; shutting down...`);
    await Promise.all(handlers.map((handler) => Promise.resolve(handler())));
    process.exit(0);
  };

  process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
  process.once('SIGINT', () => { void shutdown('SIGINT'); });
}
