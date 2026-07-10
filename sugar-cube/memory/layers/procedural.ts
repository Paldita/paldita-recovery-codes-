// filepath: src/memory/layers/procedural.ts
import type { MemoryLayer, Context, Signal, MemoryEntry } from '../types.js';

/**
 * Procedural - Stores learned procedures and workflows
 * How to do things, not what things are
 * Weight: 0.75
 */
export class Procedural implements MemoryLayer<{ procedure: string; steps: string[] }, MemoryEntry> {
  readonly name = 'procedural';
  readonly weight = 0.75;

  private procedures: Map<string, MemoryEntry> = new Map();
  private readonly maxProcedures = 30;

  shouldStore(input: { procedure: string; steps: string[] }, ctx: Context): boolean {
    // Store if there's a named procedure with steps
    return Boolean(input.procedure && input.steps && input.steps.length >= 2);
  }

  store(input: { procedure: string; steps: string[] }, ctx: Context): void {
    const scope = ctx.userId ? 'user' : 'project';
    const entry: MemoryEntry = {
      id: `proc-${input.procedure}`,
      layer: this.name,
      content: { procedure: input.procedure, steps: input.steps },
      timestamp: ctx.timestamp,
      context: ctx,
      tags: ['procedure', 'workflow'],
      scope,
      freshness: {
        created: ctx.timestamp,
        lastAccessed: ctx.timestamp,
        accessCount: 1,
        stalenessScore: 0
      }
    };

    this.procedures.set(input.procedure, entry);
    
    // Evict oldest if over limit
    if (this.procedures.size > this.maxProcedures) {
      let oldest: string | null = null;
      let oldestTime = Infinity;
      
      for (const [key, entry] of this.procedures) {
        if (entry.timestamp < oldestTime) {
          oldestTime = entry.timestamp;
          oldest = key;
        }
      }
      
      if (oldest) {
        this.procedures.delete(oldest);
      }
    }
  }

  retrieve(query: string, ctx: Context): MemoryEntry[] {
    const queryLower = query.toLowerCase();
    const results: MemoryEntry[] = [];
    
    for (const [, entry] of this.procedures) {
      const content = entry.content as { procedure: string; steps: string[] };
      if (content.procedure.toLowerCase().includes(queryLower)) {
        results.push(entry);
      } else if (content.steps.some(s => s.toLowerCase().includes(queryLower))) {
        results.push(entry);
      }
    }

    return results.slice(0, 5);
  }

  emitSignals?(): Signal[] {
    return [];
  }
}