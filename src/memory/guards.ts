// filepath: src/memory/guards.ts
import type { Context, MemoryEntry } from '../memory/types.js';

/**
 * FailureSafeguards - Prevents common failure modes
 * 
 * - Memory explosion → enforce shouldStore
 * - Infinite loops → execution caps
 * - Redundant writes → deduplication
 * - Slowdowns → limit retrieval calls
 */
export class FailureSafeguards {
  // Execution caps
  private maxStoreCalls = 100;
  private maxRetrieveCalls = 50;
  private maxExecutionTime = 30000; // 30 seconds

  // Counters for current request
  private storeCallCount = 0;
  private retrieveCallCount = 0;
  private executionStartTime = 0;

  // Deduplication
  private recentStores: Set<string> = new Set();
  private readonly dedupWindow = 5000; // 5 seconds

  /**
   * Check if we should allow a store operation
   */
  canStore(layerName: string, ctx: Context): { allowed: boolean; reason?: string } {
    // Check execution time
    if (this.executionStartTime > 0) {
      const elapsed = Date.now() - this.executionStartTime;
      if (elapsed > this.maxExecutionTime) {
        return { allowed: false, reason: 'Execution time exceeded' };
      }
    }

    // Check store call limit
    if (this.storeCallCount >= this.maxStoreCalls) {
      return { allowed: false, reason: 'Store call limit reached' };
    }

    // Check deduplication
    const storeKey = `${layerName}:${ctx.requestId}`;
    if (this.recentStores.has(storeKey)) {
      return { allowed: false, reason: 'Duplicate store operation' };
    }

    return { allowed: true };
  }

  /**
   * Check if we should allow a retrieve operation
   */
  canRetrieve(): { allowed: boolean; reason?: string } {
    // Check execution time
    if (this.executionStartTime > 0) {
      const elapsed = Date.now() - this.executionStartTime;
      if (elapsed > this.maxExecutionTime) {
        return { allowed: false, reason: 'Execution time exceeded' };
      }
    }

    // Check retrieve call limit
    if (this.retrieveCallCount >= this.maxRetrieveCalls) {
      return { allowed: false, reason: 'Retrieve call limit reached' };
    }

    return { allowed: true };
  }

  /**
   * Record a store operation
   */
  recordStore(layerName: string, ctx: Context): void {
    this.storeCallCount++;
    
    const storeKey = `${layerName}:${ctx.requestId}`;
    this.recentStores.add(storeKey);

    // Clean old entries periodically
    if (this.recentStores.size > 1000) {
      this.cleanOldStores();
    }
  }

  /**
   * Record a retrieve operation
   */
  recordRetrieve(): void {
    this.retrieveCallCount++;
  }

  /**
   * Start execution tracking
   */
  startExecution(): void {
    this.executionStartTime = Date.now();
    this.storeCallCount = 0;
    this.retrieveCallCount = 0;
  }

  /**
   * End execution tracking
   */
  endExecution(): void {
    this.executionStartTime = 0;
    this.storeCallCount = 0;
    this.retrieveCallCount = 0;
  }

  /**
   * Get current stats
   */
  getStats(): {
    storeCalls: number;
    retrieveCalls: number;
    executionTime: number;
    recentStores: number;
  } {
    return {
      storeCalls: this.storeCallCount,
      retrieveCalls: this.retrieveCallCount,
      executionTime: this.executionStartTime > 0 ? Date.now() - this.executionStartTime : 0,
      recentStores: this.recentStores.size
    };
  }

  /**
   * Set custom limits
   */
  setLimits(limits: {
    maxStoreCalls?: number;
    maxRetrieveCalls?: number;
    maxExecutionTime?: number;
  }): void {
    if (limits.maxStoreCalls) this.maxStoreCalls = limits.maxStoreCalls;
    if (limits.maxRetrieveCalls) this.maxRetrieveCalls = limits.maxRetrieveCalls;
    if (limits.maxExecutionTime) this.maxExecutionTime = limits.maxExecutionTime;
  }

  /**
   * Clean old store entries
   */
  private cleanOldStores(): void {
    const now = Date.now();
    for (const key of this.recentStores) {
      // Simple approach: keep only half
      const arr = Array.from(this.recentStores);
      this.recentStores = new Set(arr.slice(arr.length / 2));
      break;
    }
  }
}

/**
 * GuardedMemoryRouter - MemoryRouter with failure safeguards
 */
export class GuardedMemoryRouter {
  private router: any;
  private safeguards: FailureSafeguards;

  constructor(router: any) {
    this.router = router;
    this.safeguards = new FailureSafeguards();
  }

  async store(input: unknown, ctx: Context): Promise<void> {
    const check = this.safeguards.canStore('router', ctx);
    if (!check.allowed) {
      console.warn(`Store blocked: ${check.reason}`);
      return;
    }

    this.safeguards.recordStore('router', ctx);
    await this.router.store(input, ctx);
  }

  async retrieve(query: string, ctx: Context, options?: { limit?: number }): Promise<MemoryEntry[]> {
    const check = this.safeguards.canRetrieve();
    if (!check.allowed) {
      console.warn(`Retrieve blocked: ${check.reason}`);
      return [];
    }

    this.safeguards.recordRetrieve();
    return this.router.retrieve(query, ctx, options);
  }

  getSafeguards(): FailureSafeguards {
    return this.safeguards;
  }

  startExecution(): void {
    this.safeguards.startExecution();
  }

  endExecution(): void {
    this.safeguards.endExecution();
  }
}