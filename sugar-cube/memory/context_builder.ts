// filepath: src/memory/context_builder.ts
import type { MemoryEntry } from '../memory/types.js';
import { FusionEngine } from './fusion.js';
import { Reranker } from './reranker.js';

const MAX_TOKENS = 2000;

/**
 * ContextBuilder - Combines memory outputs with current input
 * Enforces token limit and prioritizes high-weight layers
 */
export class ContextBuilder {
  private fusion: FusionEngine;
  private reranker: Reranker;

  constructor() {
    this.fusion = new FusionEngine();
    this.reranker = new Reranker();
  }

  /**
   * Build context from memory entries and current input
   */
  buildContext(params: {
    memoryEntries: MemoryEntry[];
    currentInput: string;
    options?: {
      maxTokens?: number;
      includeMemory?: boolean;
      applyReranking?: boolean;
    };
  }): ContextOutput {
    const maxTokens = params.options?.maxTokens || MAX_TOKENS;
    const includeMemory = params.options?.includeMemory !== false;
    const applyReranking = params.options?.applyReranking !== false;

    let entries = params.memoryEntries;

    // Step 1: Fusion - deduplicate
    entries = this.fusion.fuse(entries);

    // Step 2: Rerank if enabled
    if (applyReranking) {
      entries = this.reranker.rerank(entries, params.currentInput);
    }

    // Step 3: Build context sections
    const sections: ContextSection[] = [];

    // Add current input
    sections.push({
      type: 'current_input',
      content: params.currentInput,
      tokens: this.estimateTokens(params.currentInput),
      priority: 100
    });

    // Add memory entries (prioritized by weight)
    if (includeMemory) {
      let remainingTokens = maxTokens - sections[0].tokens;

      for (const entry of entries) {
        const content = typeof entry.content === 'string' 
          ? entry.content 
          : JSON.stringify(entry.content);
        
        const entryTokens = this.estimateTokens(content);

        if (entryTokens > remainingTokens) {
          break;
        }

        sections.push({
          type: 'memory',
          layer: entry.layer,
          content,
          tokens: entryTokens,
          priority: entry.layer === 'mem0' ? 90 :
                    entry.layer === 'failure_pattern' ? 85 :
                    entry.layer === 'hindsight' ? 80 :
                    entry.layer === 'procedural' ? 70 :
                    entry.layer === 'mem_palace' ? 60 :
                    entry.layer === 'episodic' ? 50 :
                    entry.layer === 'langmem' ? 40 :
                    30,
          metadata: {
            timestamp: entry.timestamp,
            tags: entry.tags
          }
        });

        remainingTokens -= entryTokens;
      }
    }

    // Sort by priority
    sections.sort((a, b) => b.priority - a.priority);

    // Build final context string
    const context = this.assembleContext(sections, maxTokens);

    return {
      context,
      sections,
      tokenCount: this.estimateTokens(context),
      truncated: sections.length < (entries.length + 1)
    };
  }

  /**
   * Estimate token count (rough approximation)
   */
  private estimateTokens(text: string): number {
    // Rough estimate: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  /**
   * Assemble context from sections
   */
  private assembleContext(sections: ContextSection[], maxTokens: number): string {
    const parts: string[] = [];
    let currentTokens = 0;

    for (const section of sections) {
      if (currentTokens + section.tokens > maxTokens) {
        break;
      }
      parts.push(section.content);
      currentTokens += section.tokens;
    }

    return parts.join('\n\n');
  }

  /**
   * Get reranker for external configuration
   */
  getReranker(): Reranker {
    return this.reranker;
  }
}

export interface ContextSection {
  type: 'current_input' | 'memory' | 'system';
  layer?: string;
  content: string;
  tokens: number;
  priority: number;
  metadata?: Record<string, unknown>;
}

export interface ContextOutput {
  context: string;
  sections: ContextSection[];
  tokenCount: number;
  truncated: boolean;
}