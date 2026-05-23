// filepath: src/memory/types.ts
/**
 * Base interfaces for Sugar Cube Cognitive Memory System v3
 * Enhanced with Claude Code-inspired 7-layer architecture
 */

export interface Context {
  requestId: string;
  timestamp: number;
  userId?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

export interface Signal {
  id: string;
  type: SignalType;
  payload: unknown;
  source: string;
  timestamp: number;
  priority: SignalPriority;
}

export type SignalType =
  | 'correction_event'
  | 'procedure_learned'
  | 'failure_pattern_detected'
  | 'memory_stored'
  | 'context_updated'
  | 'staleness_warning'
  | 'memory_compacted';

export type SignalPriority = 'low' | 'medium' | 'high' | 'critical';

export interface MemoryLayer<TInput = unknown, TMemory = unknown> {
  readonly name: string;
  readonly weight: number;

  shouldStore(input: TInput, ctx: Context): boolean;
  store(input: TInput, ctx: Context): void;
  retrieve(query: string, ctx: Context): TMemory[];
  emitSignals?(): Signal[];
  compact?(): void; // Auto-compact for context compression
}

export interface MemoryEntry {
  id: string;
  layer: string;
  content: unknown;
  timestamp: number;
  context: Context;
  tags?: string[];
  score?: number;
  scope: MemoryScope; // Dual-scope: user vs project
  freshness: MemoryFreshness; // Staleness tracking
  aiSearchable?: boolean; // Enable AI-powered search
}

export type MemoryScope = 'user' | 'project';

export interface MemoryFreshness {
  created: number;
  lastAccessed: number;
  accessCount: number;
  stalenessScore: number; // 0-1, higher = more stale
}

export interface MemoryQuery {
  query: string;
  limit?: number;
  filters?: {
    layers?: string[];
    tags?: string[];
    since?: number;
    until?: number;
    scope?: MemoryScope;
    minFreshness?: number; // Filter out stale memories
    useAISearch?: boolean; // Enable semantic search
  };
}

// Claude Code-inspired memory types
export type MemoryType =
  | 'feedback'      // User feedback and corrections
  | 'pattern'       // Learned patterns and procedures
  | 'context'       // Session and conversation context
  | 'tool_usage'    // Tool usage patterns
  | 'error'         // Error patterns and fixes
  | 'code_snippet'  // Useful code snippets
  | 'architecture'  // System architecture knowledge
  | 'domain'        // Domain-specific knowledge

export interface TypedMemoryEntry extends MemoryEntry {
  type: MemoryType;
  content: string;
  metadata?: {
    source?: string;
    confidence?: number;
    tags?: string[];
    relatedEntries?: string[];
  };
}

// 7-Layer Memory Architecture (inspired by Claude Code)
export interface MemoryLayerConfig {
  name: string;
  capacity: number; // Max entries
  ttl: number; // Time to live in ms
  compression: 'none' | 'reactive' | 'micro' | 'trimmed'; // Auto-compact strategies
  scope: MemoryScope;
  searchable: boolean;
}