// filepath: src/memory/layers/mem0.ts
import type { MemoryLayer, Context, Signal, MemoryEntry } from '../types.js';

/**
 * Mem0 - Immediate working memory
 * Stores the most recent context and request/response pairs
 * Weight: 1.0 (highest priority for current session)
 */
export class Mem0 implements MemoryLayer<{ input: string; output: string }, MemoryEntry> {
  readonly name = 'mem0';
  readonly weight = 1.0;

  private entries: MemoryEntry[] = [];
  private readonly maxEntries = 10;

  shouldStore(input: { input: string; output: string }, ctx: Context): boolean {
    return Boolean(input.input && input.output);
  }

  store(input: { input: string; output: string }, ctx: Context): void {
    const scope = ctx.userId ? 'user' : 'project';
    const entry: MemoryEntry = {
      id: `mem0-${ctx.requestId}`,
      layer: this.name,
      content: { input: input.input, output: input.output },
      timestamp: ctx.timestamp,
      context: ctx,
      tags: ['recent', 'session'],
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
        const content = entry.content as { input: string; output: string };
        return content.input.toLowerCase().includes(queryLower) ||
               content.output.toLowerCase().includes(queryLower);
      })
      .slice(0, 5);
  }

  emitSignals?(): Signal[] {
    return [];
  }
}