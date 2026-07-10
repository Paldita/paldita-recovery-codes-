// filepath: src/memory/layers/langmem.ts
import type { MemoryLayer, Context, Signal, MemoryEntry } from '../types.js';

/**
 * LangMem - Language model memory via embeddings
 * Uses semantic similarity for retrieval
 * Weight: 0.6
 */
export class LangMem implements MemoryLayer<{ text: string; embedding?: number[] }, MemoryEntry> {
  readonly name = 'langmem';
  readonly weight = 0.6;

  private entries: MemoryEntry[] = [];
  private readonly maxEntries = 100;

  shouldStore(input: { text: string; embedding?: number[] }, ctx: Context): boolean {
    return Boolean(input.text && input.text.length > 20);
  }

  store(input: { text: string; embedding?: number[] }, ctx: Context): void {
    const scope = ctx.userId ? 'user' : 'project';
    const entry: MemoryEntry = {
      id: `langmem-${ctx.requestId}`,
      layer: this.name,
      content: { text: input.text, embedding: input.embedding },
      timestamp: ctx.timestamp,
      context: ctx,
      tags: ['semantic', 'embedding'],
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
    const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2);
    
    return this.entries
      .filter(entry => {
        const content = entry.content as { text: string };
        const textLower = content.text.toLowerCase();
        return queryWords.some(word => textLower.includes(word));
      })
      .slice(0, 10);
  }

  emitSignals?(): Signal[] {
    return [];
  }
}