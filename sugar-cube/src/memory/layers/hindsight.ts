// filepath: src/memory/layers/hindsight.ts
import type { MemoryLayer, Context, Signal, MemoryEntry } from '../types.js';

/**
 * Hindsight - Evaluates past decisions and outcomes
 * Analyzes what worked vs what didn't after the fact
 * Weight: 0.8
 */
export class Hindsight implements MemoryLayer<{ plan: string; result: string; success: boolean }, MemoryEntry> {
  readonly name = 'hindsight';
  readonly weight = 0.8;

  private entries: MemoryEntry[] = [];
  private readonly maxEntries = 50;

  shouldStore(input: { plan: string; result: string; success: boolean }, ctx: Context): boolean {
    return Boolean(input.plan && input.result && input.result.length > 10);
  }

  store(input: { plan: string; result: string; success: boolean }, ctx: Context): void {
    const scope = ctx.userId ? 'user' : 'project';
    const entry: MemoryEntry = {
      id: `hindsight-${ctx.requestId}`,
      layer: this.name,
      content: { 
        plan: input.plan, 
        result: input.result, 
        success: input.success 
      },
      timestamp: ctx.timestamp,
      context: ctx,
      tags: [input.success ? 'success' : 'failure', 'evaluation'],
      scope,
      freshness: {
        created: ctx.timestamp,
        lastAccessed: ctx.timestamp,
        accessCount: 1,
        stalenessScore: 0
      }
    };

    this.entries.unshift(entry);
    
    if (this.entries.length > this.maxEntries) {
      this.entries = this.entries.slice(0, this.maxEntries);
    }
  }

  retrieve(query: string, ctx: Context): MemoryEntry[] {
    const queryLower = query.toLowerCase();
    
    return this.entries
      .filter(entry => {
        const content = entry.content as { plan: string; result: string };
        return content.plan.toLowerCase().includes(queryLower) ||
               content.result.toLowerCase().includes(queryLower);
      })
      .slice(0, 10);
  }

  emitSignals?(): Signal[] {
    return [];
  }
}