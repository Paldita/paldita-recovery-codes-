// filepath: src/memory/core/router.ts
import type { Context, Signal, MemoryLayer, MemoryEntry } from '../types.js';
import { MemoryRegistry } from './registry.js';

/**
 * MemoryRouter - Core orchestrator for memory layers
 * STRICT: No direct layer-to-layer communication
 * All routing goes through this router
 */
export class MemoryRouter {
  private registry: MemoryRegistry;
  private signalEmitter?: (signals: Signal[]) => void;

  constructor(registry: MemoryRegistry) {
    this.registry = registry;
  }

  setSignalEmitter(emitter: (signals: Signal[]) => void): void {
    this.signalEmitter = emitter;
  }

  /**
   * Store input across all applicable layers
   */
  async store(input: unknown, ctx: Context): Promise<void> {
    const layers = this.registry.getAll();
    const signals: Signal[] = [];

    for (const layer of layers) {
      try {
        // Each layer independently decides if it should store
        const shouldStore = (layer as any).shouldStore?.(input, ctx);
        if (shouldStore) {
          (layer as any).store(input, ctx);
          
          // Collect signals from layer
          const layerSignals = (layer as any).emitSignals?.() || [];
          signals.push(...layerSignals);
        }
      } catch (error) {
        // Log but don't fail the entire store operation
        console.error(`Layer ${layer.name} store failed:`, error);
      }
    }

    // Emit collected signals through the signal bus
    if (signals.length === 0) {
      signals.push({
        id: `signal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        type: 'memory_stored',
        payload: { input, ctx },
        source: 'memory-router',
        timestamp: Date.now(),
        priority: 'medium',
      });
    }

    if (this.signalEmitter) {
      this.signalEmitter(signals);
    }
  }

  /**
   * Retrieve from all layers and merge results
   */
  async retrieve(query: string, ctx: Context, options?: { limit?: number }): Promise<MemoryEntry[]> {
    const layers = this.registry.getAll();
    const results: MemoryEntry[] = [];

    for (const layer of layers) {
      try {
        const layerResults = (layer as any).retrieve(query, ctx);
        // Add layer weight to score
        for (const entry of layerResults) {
          entry.score = (entry.score || 0) * layer.weight;
        }
        results.push(...layerResults);
      } catch (error) {
        console.error(`Layer ${layer.name} retrieve failed:`, error);
      }
    }

    // Sort by score descending
    results.sort((a, b) => (b.score || 0) - (a.score || 0));

    const limit = options?.limit || 50;
    return results.slice(0, limit);
  }

  /**
   * Get all layer names
   */
  getLayerNames(): string[] {
    return this.registry.getAll().map(l => l.name);
  }
}