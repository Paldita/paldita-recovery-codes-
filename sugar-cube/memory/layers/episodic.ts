// filepath: src/memory/layers/episodic.ts
import type { MemoryLayer, Context, Signal, MemoryEntry } from '../types.js';

/**
 * Episodic - Stores distinct experiences/events
 * Timeline-based memory of what happened when
 * Weight: 0.65
 */
export class Episodic implements MemoryLayer<{ event: string; participants?: string[]; location?: string }, MemoryEntry> {
  readonly name = 'episodic';
  readonly weight = 0.65;

  private events: MemoryEntry[] = [];
  private readonly maxEntries = 200;

  shouldStore(input: { event: string; participants?: string[]; location?: string }, ctx: Context): boolean {
    return Boolean(input.event && input.event.length > 10);
  }

  store(input: { event: string; participants?: string[]; location?: string }, ctx: Context): void {
    const scope = ctx.userId ? 'user' : 'project';
    const entry: MemoryEntry = {
      id: `episodic-${ctx.requestId}`,
      layer: this.name,
      content: input,
      timestamp: ctx.timestamp,
      context: ctx,
      tags: ['event', 'experience'],
      scope,
      freshness: {
        created: ctx.timestamp,
        lastAccessed: ctx.timestamp,
        accessCount: 1,
        stalenessScore: 0
      }
    };

    this.events.unshift(entry);
    
    if (this.events.length > this.maxEntries) {
      this.events = this.events.slice(0, this.maxEntries);
    }
  }

  retrieve(query: string, ctx: Context): MemoryEntry[] {
    const queryLower = query.toLowerCase();
    
    return this.events
      .filter(entry => {
        const content = entry.content as { event: string; participants?: string[]; location?: string };
        return content.event.toLowerCase().includes(queryLower) ||
               content.participants?.some(p => p.toLowerCase().includes(queryLower)) ||
               content.location?.toLowerCase().includes(queryLower);
      })
      .slice(0, 10);
  }

  emitSignals?(): Signal[] {
    return [];
  }
}