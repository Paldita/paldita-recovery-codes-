// filepath: src/memory/reranker.ts
import type { MemoryEntry } from '../memory/types.js';

/**
 * Reranker - Applies dynamic scoring with failure pattern penalties
 */
export class Reranker {
  private failurePenalties: Map<string, number> = new Map();
  private readonly baseScore = 1.0;
  private readonly maxPenalty = 0.5;

  /**
   * Update failure patterns for penalty calculation
   */
  updateFailurePatterns(failures: Array<{ error: string; frequency: number }>): void {
    for (const failure of failures) {
      const normalized = this.normalizeError(failure.error);
      const penalty = Math.min(
        (failure.frequency / 10) * this.maxPenalty,
        this.maxPenalty
      );
      this.failurePenalties.set(normalized, penalty);
    }
  }

  /**
   * Rerank entries with dynamic scoring
   */
  rerank(
    entries: MemoryEntry[], 
    query: string,
    options?: { applyPenalties?: boolean }
  ): MemoryEntry[] {
    const applyPenalties = options?.applyPenalties !== false;
    const queryLower = query.toLowerCase();
    const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2);

    return entries.map(entry => {
      let score = entry.score || this.baseScore;

      // Boost: exact query match
      const contentStr = JSON.stringify(entry.content).toLowerCase();
      if (contentStr.includes(queryLower)) {
        score *= 1.5;
      }

      // Boost: word overlap
      const wordMatches = queryWords.filter(w => contentStr.includes(w)).length;
      score *= (1 + wordMatches * 0.1);

      // Boost: recent entries
      const ageMs = Date.now() - entry.timestamp;
      const ageHours = ageMs / (1000 * 60 * 60);
      if (ageHours < 1) {
        score *= 1.2;
      } else if (ageHours < 24) {
        score *= 1.1;
      }

      // Penalty: apply failure pattern penalties
      if (applyPenalties) {
        for (const [pattern, penalty] of this.failurePenalties) {
          if (contentStr.includes(pattern)) {
            score *= (1 - penalty);
          }
        }
      }

      // Apply layer weight
      score *= entry.layer === 'mem0' ? 1.0 :
               entry.layer === 'failure_pattern' ? 0.8 :
               entry.layer === 'hindsight' ? 0.75 :
               entry.layer === 'procedural' ? 0.7 :
               entry.layer === 'mem_palace' ? 0.6 :
               entry.layer === 'episodic' ? 0.5 :
               entry.layer === 'langmem' ? 0.4 :
               0.3;

      return { ...entry, score };
    }).sort((a, b) => (b.score || 0) - (a.score || 0));
  }

  /**
   * Clear failure penalties
   */
  clearPenalties(): void {
    this.failurePenalties.clear();
  }

  private normalizeError(error: string): string {
    return error
      .replace(/\d+/g, 'N')
      .replace(/[a-f0-9]{8,}/g, 'ID')
      .toLowerCase()
      .trim();
  }
}