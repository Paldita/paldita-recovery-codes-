/**
 * Agent Communication Protocol (ACP) helper.
 * - Uses injected signer/verifier functions to avoid embedding cryptographic code
 * - Relies on a Redis client that implements `publish` and `subscribe(channel, listener)` (node-redis v4)
 * - Provides replay protection via in-memory nonce cache (best-effort; production should use persistent store)
 */

export interface ACPSigner {
  sign: (payload: string, opts?: { nonce?: string; timestamp?: number }) => Promise<string> | string;
  verify: (payload: string, signature: string, opts?: { nonce?: string; timestamp?: number }) => Promise<boolean> | boolean;
}

export interface ACPOptions {
  redisClient: any; // node-redis v4 client
  signer: ACPSigner;
  nonceTtlMs?: number; // replay protection window; default 120000 (2 min)
  logger?: Pick<Console, 'log' | 'warn' | 'error' | 'info'>;
}

export class ACP {
  private redis: any;
  private signer: ACPSigner;
  private nonceTtlMs: number;
  private nonceCache: Map<string, number> = new Map();
  private logger: Pick<Console, 'log' | 'warn' | 'error' | 'info'>;

  constructor(opts: ACPOptions) {
    this.redis = opts.redisClient;
    this.signer = opts.signer;
    this.nonceTtlMs = opts.nonceTtlMs ?? 2 * 60 * 1000;
    this.logger = opts.logger ?? console;
  }

  private cleanupCache() {
    const now = Date.now();
    for (const [k, exp] of Array.from(this.nonceCache.entries())) {
      if (exp <= now) this.nonceCache.delete(k);
    }
  }

  async publish(channel: string, payload: any): Promise<void> {
    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const timestamp = Date.now();
    const body = JSON.stringify(payload);
    const signature = await this.signer.sign(body, { nonce, timestamp });
    const frame = { payload: body, metadata: { nonce, timestamp, signature } };
    await this.redis.publish(channel, JSON.stringify(frame));
  }

  async subscribe(channel: string, handler: (payload: any, meta: any) => Promise<void> | void): Promise<void> {
    // node-redis v4: subscribe(channel, listener)
    if (typeof this.redis.subscribe === 'function') {
      await this.redis.subscribe(channel, async (msg: string) => {
        try {
          const frame = JSON.parse(msg);
          const body = frame.payload;
          const meta = frame.metadata ?? {};
          // replay protection
          this.cleanupCache();
          if (!meta.nonce || !meta.timestamp || !meta.signature) {
            this.logger.warn('ACP: missing metadata, rejecting');
            return;
          }
          if (this.nonceCache.has(meta.nonce)) {
            this.logger.warn('ACP: replay detected, ignoring nonce', meta.nonce);
            return;
          }
          // verify signature
          const ok = await this.signer.verify(body, meta.signature, { nonce: meta.nonce, timestamp: meta.timestamp });
          if (!ok) {
            this.logger.warn('ACP: signature verification failed');
            return;
          }
          // Accept and record nonce
          this.nonceCache.set(meta.nonce, Date.now() + this.nonceTtlMs);
          let parsed: any;
          try { parsed = JSON.parse(body); } catch { parsed = body; }
          await handler(parsed, meta);
        } catch (err: any) {
          this.logger.error('ACP subscriber error:', err && err.message);
        }
      });
    } else {
      // Fallback: use PSUBSCRIBE style
      await this.redis.psubscribe(channel, async (msg: string) => {
        try {
          const frame = JSON.parse(msg);
          const body = frame.payload;
          const meta = frame.metadata ?? {};
          this.cleanupCache();
          if (!meta.nonce || !meta.timestamp || !meta.signature) return;
          if (this.nonceCache.has(meta.nonce)) return;
          const ok = await this.signer.verify(body, meta.signature, { nonce: meta.nonce, timestamp: meta.timestamp });
          if (!ok) return;
          this.nonceCache.set(meta.nonce, Date.now() + this.nonceTtlMs);
          let parsed: any;
          try { parsed = JSON.parse(body); } catch { parsed = body; }
          await handler(parsed, meta);
        } catch (err: any) {
          this.logger.error('ACP psubscriber error:', err && err.message);
        }
      });
    }
  }
}
