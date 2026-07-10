// filepath: src/memory/index.ts
/**
 * Sugar Cube Cognitive Memory System v3
 * 
 * Architecture:
 * - 8 isolated memory layers (no direct communication)
 * - MemoryRegistry manages layer registration
 * - MemoryRouter orchestrates all layer access
 * - SignalBus is the only cross-layer mechanism
 * - SignalProcessor applies rule-based transformations
 */

// Types
export * from './types.js';

// Layers
export { Mem0 } from './layers/mem0.js';
export { Hindsight } from './layers/hindsight.js';
export { MemPalace } from './layers/mem_palace.js';
export { LangMem } from './layers/langmem.js';
export { Procedural } from './layers/procedural.js';
export { Episodic } from './layers/episodic.js';
export { FailurePattern } from './layers/failure_pattern.js';
export { Abstraction } from './layers/abstraction.js';

// Core
export { MemoryRegistry } from './core/registry.js';
export { MemoryRouter } from './core/router.js';

// Signals
export { SignalBus } from './signals/bus.js';
export { SignalProcessor } from './signals/processor.js';

// Fusion + Reranking
export { FusionEngine } from './fusion.js';
export { Reranker } from './reranker.js';

// Context Builder
export { ContextBuilder } from './context_builder.js';
export type { ContextOutput, ContextSection } from './context_builder.js';

// Feedback
export { FeedbackAnalyzer, FeedbackLoop } from './feedback.js';

// Failure Safeguards
export { FailureSafeguards, GuardedMemoryRouter } from './guards.js';

// Enhanced Manager
export { EnhancedMemoryManager } from './enhanced_manager.js';
import { MemoryRegistry } from './core/registry.js';
import { MemoryRouter } from './core/router.js';
import { SignalBus } from './signals/bus.js';
import { Mem0 } from './layers/mem0.js';
import { Hindsight } from './layers/hindsight.js';
import { MemPalace } from './layers/mem_palace.js';
import { LangMem } from './layers/langmem.js';
import { Procedural } from './layers/procedural.js';
import { Episodic } from './layers/episodic.js';
import { FailurePattern } from './layers/failure_pattern.js';
import { Abstraction } from './layers/abstraction.js';

export function createMemorySystem() {
  const registry = new MemoryRegistry();
  const signalBus = new SignalBus();
  const router = new MemoryRouter(registry);

  // Register all layers
  registry.register(new Mem0());
  registry.register(new Hindsight());
  registry.register(new MemPalace());
  registry.register(new LangMem());
  registry.register(new Procedural());
  registry.register(new Episodic());
  registry.register(new FailurePattern());
  registry.register(new Abstraction());

  // Connect router to signal bus
  router.setSignalEmitter((signals) => signalBus.emitBatch(signals));

  return {
    registry,
    signalBus,
    router
  };
}