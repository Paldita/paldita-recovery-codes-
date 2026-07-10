/**
 * SUGAR CUBE SECURITY CORE: 5 SECURITY WALLS (HAND-WRITTEN)
 *
 * Five independent layers prevent attackers from accessing user code or data.
 * Even if one layer is breached, four others remain.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import type { RedisClientType as Redis } from 'redis';

export interface SecurityEvent {
  type: 'rate_limit_exceeded' | 'unauthorized_path_access' | 'network_violation' | 'env_access_attempt';
  identifier: string;
  timestamp: Date;
  details: Record<string, unknown>;
}

export interface SecurityPolicy {
  projectRoot?: string;
  allowedHosts: string[];
  allowedPaths?: string[];
  defaultDeny?: boolean;
}

export interface SecurityWalls {
  validateProjectPath(p: string): void;
  validateNetworkCall(url: string): void;
  protectEnvFile(): void;
  enforceRateLimit(scope: string, identifier: string, maxAttempts: number): Promise<void>;
  isBinaryCompiled(): boolean;
  auditSecurityEvent(event: SecurityEvent): Promise<void>;
}

const inMemoryRate = new Map<string, { count: number; firstAt: number }>();
const DEFAULT_POLICY: SecurityPolicy = {
  projectRoot: process.cwd(),
  allowedHosts: ['api.sugarcube.ai', 'hub.sugarcube.ai', 'git.sugarcube.ai', 'models.ollama.local', 'sarvam-api.example.com', 'localhost', '127.0.0.1'],
  defaultDeny: true,
};

export function initializeSecurityWalls(config: unknown, pool?: Pool, redis?: Redis): SecurityWalls {
  const policy = loadSecurityPolicy(config);
  const projectBoundary = path.resolve(policy.projectRoot ?? process.cwd());

  return {
    validateProjectPath(p: string) {
      const resolved = path.resolve(p);
      const allowed = isPathAllowed(projectBoundary, resolved, policy.allowedPaths);
      if (!allowed) {
        const ev: SecurityEvent = { type: 'unauthorized_path_access', identifier: resolved, timestamp: new Date(), details: { requested: p, policy: policy.allowedPaths ?? [] } };
        void this.auditSecurityEvent(ev);
        throw new Error('Path access outside project boundary');
      }
      return;
    },

    validateNetworkCall(urlStr: string) {
      try {
        const u = new URL(urlStr);
        const allowedHost = policy.allowedHosts.includes(u.hostname) || policy.allowedHosts.includes('*');
        if (!allowedHost) {
          const ev: SecurityEvent = { type: 'network_violation', identifier: u.hostname, timestamp: new Date(), details: { url: urlStr } };
          void this.auditSecurityEvent(ev);
          throw new Error('Network call blocked by policy');
        }
      } catch {
        throw new Error('Invalid URL');
      }
    },

    protectEnvFile() {
      for (const f of PROTECTED_FILES) {
        try {
          const p = path.resolve(f.replace(/^~\//, `${process.env.HOME || process.env.USERPROFILE || ''}/`));
          if (fs.existsSync(p)) fs.chmodSync(p, 0o600);
        } catch {
          // best-effort
        }
      }
    },

    async enforceRateLimit(scope: string, identifier: string, maxAttempts: number) {
      try {
        if (redis && (redis as any).multi) {
          const key = `rate:${scope}:${identifier}`;
          const now = Date.now();
          const window = 60 * 1000;
          await (redis as any).zAdd(key, { score: now, value: String(now) });
          await (redis as any).zRemRangeByScore(key, 0, now - window);
          await (redis as any).expire(key, 60);
          const c = await (redis as any).zCard(key);
          if (c > maxAttempts) {
            await lockoutIp(redis, identifier, 5 * 60 * 1000);
            const ev: SecurityEvent = { type: 'rate_limit_exceeded', identifier, timestamp: new Date(), details: { scope, attempts: c } };
            void this.auditSecurityEvent(ev);
            throw new Error('Rate limit exceeded');
          }
          return;
        }
      } catch {
        // fallback to in-memory
      }

      const now = Date.now();
      const key = `${scope}:${identifier}`;
      const entry = inMemoryRate.get(key) ?? { count: 0, firstAt: now };
      if (now - entry.firstAt > 60 * 1000) {
        entry.count = 0;
        entry.firstAt = now;
      }
      entry.count += 1;
      inMemoryRate.set(key, entry);
      if (entry.count > maxAttempts) {
        void this.auditSecurityEvent({ type: 'rate_limit_exceeded', identifier, timestamp: new Date(), details: { scope, attempts: entry.count } });
        throw new Error('Rate limit exceeded');
      }
    },

    isBinaryCompiled(): boolean {
      try {
        const pkgPath = path.resolve(process.cwd(), 'dist');
        return fs.existsSync(pkgPath) && fs.statSync(pkgPath).isDirectory();
      } catch {
        return false;
      }
    },

    async auditSecurityEvent(event: SecurityEvent) {
      try {
        if (pool) {
          await pool.query('INSERT INTO security_events(type, identifier, details, created_at) VALUES($1,$2,$3::jsonb,now())', [event.type, event.identifier, JSON.stringify(event.details || {})]);
          return;
        }
      } catch {
        // best-effort
      }

      persistSecurityEvent(event);
    },
  };
}

export async function lockoutIp(redis: Redis, ip: string, durationMs: number): Promise<void> {
  try {
    if (redis && (redis as any).set) {
      await (redis as any).set(`lockout:ip:${ip}`, '1', { PX: durationMs });
    }
  } catch {
    // ignore
  }
}

export async function isIpLocked(redis: Redis, ip: string): Promise<boolean> {
  try {
    if (redis && (redis as any).get) {
      const v = await (redis as any).get(`lockout:ip:${ip}`);
      return !!v;
    }
  } catch {
    // ignore
  }
  return false;
}

export const WHITELIST_HOSTS = new Set<string>(DEFAULT_POLICY.allowedHosts);

export const PROTECTED_FILES = ['.env', '.env.local', '.git/config', '~/.ssh', '/etc/passwd', '/etc/shadow'];

function loadSecurityPolicy(config: unknown): SecurityPolicy {
  const loaded = (config ?? {}) as Partial<SecurityPolicy> & { allowedHosts?: string[] | string };
  const policy: SecurityPolicy = {
    ...DEFAULT_POLICY,
    ...loaded,
    allowedHosts: normalizeHosts(loaded.allowedHosts ?? DEFAULT_POLICY.allowedHosts),
  };

  const candidatePaths = [path.resolve(process.cwd(), '.sugar', 'security-policy.json'), path.resolve(process.cwd(), 'security-policy.json')];
  for (const candidate of candidatePaths) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(candidate, 'utf8')) as Partial<SecurityPolicy> & { allowedHosts?: string[] | string };
      policy.allowedHosts = normalizeHosts(raw.allowedHosts ?? policy.allowedHosts);
      if (raw.projectRoot) policy.projectRoot = raw.projectRoot;
      if (Array.isArray(raw.allowedPaths)) policy.allowedPaths = raw.allowedPaths;
      if (typeof raw.defaultDeny === 'boolean') policy.defaultDeny = raw.defaultDeny;
    } catch {
      // ignore malformed policy files
    }
    break;
  }

  return policy;
}

function normalizeHosts(value: string[] | string | undefined): string[] {
  if (Array.isArray(value)) return value.map((entry) => entry.trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((entry) => entry.trim()).filter(Boolean);
  return DEFAULT_POLICY.allowedHosts;
}

function isPathAllowed(projectBoundary: string, resolvedPath: string, allowedPaths?: string[]): boolean {
  if (resolvedPath.startsWith(projectBoundary)) return true;
  if (allowedPaths?.some((candidate) => resolvedPath.startsWith(path.resolve(projectBoundary, candidate)))) return true;
  return false;
}

function persistSecurityEvent(ev: SecurityEvent): void {
  const auditPath = path.resolve(process.cwd(), '.sugar', 'security-audit.jsonl');
  try {
    fs.mkdirSync(path.dirname(auditPath), { recursive: true });
    fs.appendFileSync(auditPath, `${JSON.stringify({ ...ev, timestamp: ev.timestamp.toISOString() })}\n`);
  } catch {
    // best-effort file audit fallback
  }
}
