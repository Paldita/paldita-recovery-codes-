// filepath: src/memory/layers/failure_pattern.ts
import type { MemoryLayer, Context, Signal, SignalPriority, MemoryEntry } from '../types.js';

/**
 * FailurePattern - Detects and stores recurring failure patterns
 * Learns from mistakes to avoid repeating them
 * Weight: 0.85 (high because failures are critical)
 */
export class FailurePattern implements MemoryLayer<{ error: string; context: string; frequency: number }, MemoryEntry> {
  readonly name = 'failure_pattern';
  readonly weight = 0.85;

  private patterns: Map<string, MemoryEntry> = new Map();
  private readonly minFrequency = 2;

  shouldStore(input: { error: string; context: string; frequency: number }, ctx: Context): boolean {
    return input.frequency >= this.minFrequency;
  }

  store(input: { error: string; context: string; frequency: number }, ctx: Context): void {
    const key = this.normalizeError(input.error);
    const scope = ctx.userId ? 'user' : 'project';
    
    const entry: MemoryEntry = {
      id: `failure-${key}`,
      layer: this.name,
      content: { 
        error: input.error, 
        context: input.context, 
        frequency: input.frequency 
      },
      timestamp: ctx.timestamp,
      context: ctx,
      tags: ['failure', 'pattern'],
      score: input.frequency,
      scope,
      freshness: {
        created: ctx.timestamp,
        lastAccessed: ctx.timestamp,
        accessCount: 1,
        stalenessScore: 0
      }
    };

    this.patterns.set(key, entry);
  }

  retrieve(query: string, ctx: Context): MemoryEntry[] {
    const queryLower = query.toLowerCase();
    const results: MemoryEntry[] = [];
    
    for (const [, entry] of this.patterns) {
      const content = entry.content as { error: string; context: string };
      if (content.error.toLowerCase().includes(queryLower) ||
          content.context.toLowerCase().includes(queryLower)) {
        results.push(entry);
      }
    }

    return results.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 5);
  }

  emitSignals?(): Signal[] {
    const signals: Signal[] = [];
    
    for (const [key, entry] of this.patterns) {
      const content = entry.content as { error: string; frequency: number };
      if (content.frequency >= 3) {
        signals.push({
          id: `signal-${key}`,
          type: 'failure_pattern_detected',
          payload: { error: content.error, frequency: content.frequency },
          source: this.name,
          timestamp: Date.now(),
          priority: content.frequency >= 5 ? 'critical' as SignalPriority : 'high' as SignalPriority
        });
      }
    }
    
    return signals;
  }

  private normalizeError(error: string): string {
    return error
      .replace(/\d+/g, 'N')
      .replace(/[a-f0-9]{8,}/g, 'ID')
      .toLowerCase()
      .trim();
  }
}