// filepath: src/memory/fusion.ts
import type { MemoryEntry } from '../memory/types.js';

/**
 * FusionEngine - Deduplicates and merges memory outputs
 */
export class FusionEngine {
  private seenIds: Set<string> = new Set();
  private readonly maxEntries = 50;

  /**
   * Fuse multiple memory entries - deduplicate and merge
   */
  fuse(entries: MemoryEntry[]): MemoryEntry[] {
    this.seenIds.clear();
    const fused: MemoryEntry[] = [];

    for (const entry of entries) {
      // Create a dedup key based on content
      const dedupKey = this.createDedupKey(entry);
      
      if (!this.seenIds.has(dedupKey)) {
        this.seenIds.add(dedupKey);
        fused.push(entry);
      } else {
        // Merge with existing - keep higher score
        const existing = fused.find(f => this.createDedupKey(f) === dedupKey);
        if (existing && (entry.score || 0) > (existing.score || 0)) {
          const idx = fused.indexOf(existing);
          fused[idx] = entry;
        }
      }
    }

    return fused.slice(0, this.maxEntries);
  }

  /**
   * Create a deduplication key from entry
   */
  private createDedupKey(entry: MemoryEntry): string {
    const content = entry.content;
    const contentStr = typeof content === 'string' 
      ? content 
      : JSON.stringify(content);
    
    // Simple hash - in production use proper hashing
    return contentStr.slice(0, 100);
  }

  /**
   * Merge similar entries
   */
  merge(entries: MemoryEntry[]): MemoryEntry[] {
    const groups = new Map<string, MemoryEntry[]>();

    // Group by approximate content similarity
    for (const entry of entries) {
      const key = this.getGroupKey(entry);
      const group = groups.get(key) || [];
      group.push(entry);
      groups.set(key, group);
    }

    // Merge each group
    const merged: MemoryEntry[] = [];
    for (const [, group] of groups) {
      if (group.length === 1) {
        merged.push(group[0]);
      } else {
        // Keep the one with highest score
        merged.push(group.reduce((best, current) => 
          (current.score || 0) > (best.score || 0) ? current : best
        ));
      }
    }

    return merged;
  }

  private getGroupKey(entry: MemoryEntry): string {
    const content = entry.content;
    const contentStr = typeof content === 'string' 
      ? content.toLowerCase().slice(0, 50)
      : '';
    return contentStr;
  }
}