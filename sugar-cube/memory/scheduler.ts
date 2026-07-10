/**
 * Memory Lifecycle Scheduler
 * Runs automatic memory consolidation, decay, archival, and pruning
 * Integrates with Sugar Cube runtime
 */

export interface LifecycleSchedulerConfig {
  decayInterval: number; // milliseconds
  consolidateInterval: number; // milliseconds
  archiveInterval: number; // milliseconds
  pruneInterval: number; // milliseconds
  enabled: boolean;
}

export const DEFAULT_CONFIG: LifecycleSchedulerConfig = {
  decayInterval: 60 * 60 * 1000, // 1 hour
  consolidateInterval: 6 * 60 * 60 * 1000, // 6 hours
  archiveInterval: 24 * 60 * 60 * 1000, // 1 day
  pruneInterval: 7 * 24 * 60 * 60 * 1000, // 7 days
  enabled: true,
};

export class MemoryLifecycleScheduler {
  private timers: Map<string, NodeJS.Timeout> = new Map();
  private running = false;

  constructor(
    private memorySystem: any, // createMemorySystem return type
    private config: Partial<LifecycleSchedulerConfig> = {},
  ) {}

  public async start(): Promise<void> {
    if (this.running) return;
    this.running = true;

    const cfg = { ...DEFAULT_CONFIG, ...this.config };
    if (!cfg.enabled) {
      console.log('Memory lifecycle scheduler disabled');
      return;
    }

    console.log('🧠 Memory Lifecycle Scheduler: starting...');

    // Decay timer: reduce scores of old memories
    const decayTimer = setInterval(() => {
      this.runDecay().catch((err) => console.error('Memory decay failed:', err));
    }, cfg.decayInterval);
    decayTimer.unref?.();
    this.timers.set('decay', decayTimer);

    // Consolidate timer: merge similar memories
    const consolidateTimer = setInterval(() => {
      this.runConsolidate().catch((err) => console.error('Memory consolidation failed:', err));
    }, cfg.consolidateInterval);
    consolidateTimer.unref?.();
    this.timers.set('consolidate', consolidateTimer);

    // Archive timer: move inactive memories to archived status
    const archiveTimer = setInterval(() => {
      this.runArchive().catch((err) => console.error('Memory archival failed:', err));
    }, cfg.archiveInterval);
    archiveTimer.unref?.();
    this.timers.set('archive', archiveTimer);

    // Prune timer: delete very old, low-scoring memories
    const pruneTimer = setInterval(() => {
      this.runPrune().catch((err) => console.error('Memory pruning failed:', err));
    }, cfg.pruneInterval);
    pruneTimer.unref?.();
    this.timers.set('prune', pruneTimer);

    console.log('   ✓ Decay timer set (interval: 1h)');
    console.log('   ✓ Consolidation timer set (interval: 6h)');
    console.log('   ✓ Archive timer set (interval: 1d)');
    console.log('   ✓ Prune timer set (interval: 7d)');
  }

  public async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;

    console.log('🧠 Memory Lifecycle Scheduler: stopping...');
    for (const [name, timer] of this.timers) {
      clearInterval(timer);
      console.log(`   ✓ ${name} timer cleared`);
    }
    this.timers.clear();
  }

  private async runDecay(): Promise<void> {
    console.log('[Memory] Running decay...');
    const startTime = Date.now();
    if (typeof this.memorySystem.decayMemories !== 'function') {
      console.warn('[Memory] decayMemories is not available on the configured memory system');
      return;
    }
    await this.memorySystem.decayMemories();
    const elapsed = Date.now() - startTime;
    console.log(`[Memory] Decay complete (${elapsed}ms)`);
  }

  private async runConsolidate(): Promise<void> {
    console.log('[Memory] Running consolidation...');
    const startTime = Date.now();
    if (typeof this.memorySystem.consolidateMemories !== 'function') {
      console.warn('[Memory] consolidateMemories is not available on the configured memory system');
      return;
    }
    await this.memorySystem.consolidateMemories(0.80); // Merge if >80% similar
    const elapsed = Date.now() - startTime;
    console.log(`[Memory] Consolidation complete (${elapsed}ms)`);
  }

  private async runArchive(): Promise<void> {
    console.log('[Memory] Running archival...');
    const startTime = Date.now();
    if (typeof this.memorySystem.archiveInactive !== 'function') {
      console.warn('[Memory] archiveInactive is not available on the configured memory system');
      return;
    }
    await this.memorySystem.archiveInactive(30); // Archive memories not accessed in 30+ days
    const elapsed = Date.now() - startTime;
    console.log(`[Memory] Archival complete (${elapsed}ms)`);
  }

  private async runPrune(): Promise<void> {
    console.log('[Memory] Running pruning...');
    const startTime = Date.now();
    if (typeof this.memorySystem.pruneLowScore !== 'function') {
      console.warn('[Memory] pruneLowScore is not available on the configured memory system');
      return;
    }
    await this.memorySystem.pruneLowScore(0.15, 90); // Delete if score <0.15 and older than 90 days
    const elapsed = Date.now() - startTime;
    console.log(`[Memory] Pruning complete (${elapsed}ms)`);
  }

  public isRunning(): boolean {
    return this.running;
  }
}
