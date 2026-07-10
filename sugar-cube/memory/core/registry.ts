// filepath: src/memory/core/registry.ts
import type { MemoryLayer } from '../types.js';

/**
 * MemoryRegistry - Central registry for all memory layers
 * Manages layer registration and retrieval
 */
export class MemoryRegistry {
  private layers: MemoryLayer[] = [];

  register(layer: MemoryLayer): void {
    // Avoid duplicates
    if (!this.layers.find(l => l.name === layer.name)) {
      this.layers.push(layer);
      // Keep sorted by weight descending
      this.layers.sort((a, b) => b.weight - a.weight);
    }
  }

  getAll(): MemoryLayer[] {
    return [...this.layers];
  }

  get(name: string): MemoryLayer | undefined {
    return this.layers.find(l => l.name === name);
  }

  unregister(name: string): boolean {
    const idx = this.layers.findIndex(l => l.name === name);
    if (idx >= 0) {
      this.layers.splice(idx, 1);
      return true;
    }
    return false;
  }

  getCount(): number {
    return this.layers.length;
  }
}