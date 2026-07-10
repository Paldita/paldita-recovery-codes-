// filepath: src/memory/layers/mem_palace.ts
import type { MemoryLayer, Context, Signal, MemoryEntry } from '../types.js';

/**
 * MemPalace - Method of Loci based memory organization
 * Associates memories with spatial locations for fast retrieval
 * Weight: 0.7
 */
export class MemPalace implements MemoryLayer<{ key: string; data: unknown }, MemoryEntry> {
  readonly name = 'mem_palace';
  readonly weight = 0.7;

  private loci: Map<string, MemoryEntry[]> = new Map();
  private readonly maxPerLocation = 5;

  shouldStore(input: { key: string; data: unknown }, ctx: Context): boolean {
    return Boolean(input.key && input.key.length > 2 && input.data);
  }

  store(input: { key: string; data: unknown }, ctx: Context): void {
    const scope = ctx.userId ? 'user' : 'project';
    const entry: MemoryEntry = {
      id: `palace-${ctx.requestId}`,
      layer: this.name,
      content: input.data,
      timestamp: ctx.timestamp,
      context: ctx,
      tags: ['spatial', 'loci'],
      scope,
      freshness: {
        created: ctx.timestamp,
        lastAccessed: ctx.timestamp,
        accessCount: 1,
        stalenessScore: 0
      }
    };

    const existing = this.loci.get(input.key) || [];
    existing.unshift(entry);
    
    if (existing.length > this.maxPerLocation) {
      this.loci.set(input.key, existing.slice(0, this.maxPerLocation));
    } else {
      this.loci.set(input.key, existing);
    }
  }

  retrieve(query: string, ctx: Context): MemoryEntry[] {
    let results = this.loci.get(query) || [];
    
    if (results.length === 0) {
      const queryLower = query.toLowerCase();
      for (const [, entries] of this.loci) {
        for (const entry of entries) {
          const contentStr = JSON.stringify(entry.content).toLowerCase();
          if (contentStr.includes(queryLower)) {
            results.push(entry);
          }
        }
      }
    }

    return results.slice(0, 10);
  }

  emitSignals?(): Signal[] {
    return [];
  }
}