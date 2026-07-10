// Shim types index to bridge legacy imports to source types
export type Context = import('../src/memory/types.js').Context;
export type Signal = import('../src/memory/types.js').Signal;
export type MemoryLayer = import('../src/memory/types.js').MemoryLayer;
export type MemoryEntry = import('../src/memory/types.js').MemoryEntry;
export type MemoryScope = import('../src/memory/types.js').MemoryScope;
export type MemoryFreshness = import('../src/memory/types.js').MemoryFreshness;
export type MemoryQuery = import('../src/memory/types.js').MemoryQuery;
export type TypedMemoryEntry = import('../src/memory/types.js').TypedMemoryEntry;
export type MemoryLayerConfig = import('../src/memory/types.js').MemoryLayerConfig;

// Planner and executor lightweight outputs used across execution modules
export interface PlannerOutput {
  intent: string;
  plan: string;
}

export interface ExecutorOutput {
  success: boolean;
  result?: unknown;
  error?: string;
  tool?: string;
}

export interface ValidatorOutput {
  valid: boolean;
  errors: string[];
  summary: string;
}

export type ContextLike = Context;
