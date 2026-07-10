// filepath: src/memory/layers/abstraction.ts
import type { MemoryLayer, Context, Signal, MemoryEntry } from '../types.js';

/**
 * Abstraction - Stores high-level concepts and patterns
 * Learns general rules from specific experiences
 * Weight: 0.5 (lower weight, more general)
 */
export class Abstraction implements MemoryLayer<{ concept: string; pattern: string; examples: string[] }, MemoryEntry> {
  readonly name = 'abstraction';
  readonly weight = 0.5;

  private concepts: Map<string, MemoryEntry> = new Map();
  private readonly minExamples = 3;

  shouldStore(input: { concept: string; pattern: string; examples: string[] }, ctx: Context): boolean {
    return Boolean(input.concept && input.pattern && input.examples.length >= this.minExamples);
  }

  store(input: { concept: string; pattern: string; examples: string[] }, ctx: Context): void {
    const scope = ctx.userId ? 'user' : 'project';
    const entry: MemoryEntry = {
      id: `abs-${input.concept}`,
      layer: this.name,
      content: input,
      timestamp: ctx.timestamp,
      context: ctx,
      tags: ['concept', 'pattern', 'abstraction'],
      scope,
      freshness: {
        created: ctx.timestamp,
        lastAccessed: ctx.timestamp,
        accessCount: 1,
        stalenessScore: 0
      }
    };

    this.concepts.set(input.concept, entry);
  }

  retrieve(query: string, ctx: Context): MemoryEntry[] {
    const queryLower = query.toLowerCase();
    const results: MemoryEntry[] = [];
    
    for (const [, entry] of this.concepts) {
      const content = entry.content as { concept: string; pattern: string; examples: string[] };
      if (content.concept.toLowerCase().includes(queryLower) ||
          content.pattern.toLowerCase().includes(queryLower) ||
          content.examples.some(e => e.toLowerCase().includes(queryLower))) {
        results.push(entry);
      }
    }

    return results.slice(0, 5);
  }

  emitSignals?(): Signal[] {
    return [];
  }
}