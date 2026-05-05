// filepath: src/memory/types.ts
/**
 * Base interfaces for Sugar Cube Cognitive Memory System v3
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
  | 'context_updated';

export type SignalPriority = 'low' | 'medium' | 'high' | 'critical';

export interface MemoryLayer<TInput = unknown, TMemory = unknown> {
  readonly name: string;
  readonly weight: number;

  shouldStore(input: TInput, ctx: Context): boolean;
  store(input: TInput, ctx: Context): void;
  retrieve(query: string, ctx: Context): TMemory[];
  emitSignals?(): Signal[];
}

export interface MemoryEntry {
  id: string;
  layer: string;
  content: unknown;
  timestamp: number;
  context: Context;
  tags?: string[];
  score?: number;
}

export interface MemoryQuery {
  query: string;
  limit?: number;
  filters?: {
    layers?: string[];
    tags?: string[];
    since?: number;
    until?: number;
  };
}