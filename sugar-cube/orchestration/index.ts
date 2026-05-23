/**
 * Orchestration Module - Main Exports
 * 
 * Central entry point for all orchestration functionality.
 * Exposes topology, governance, coordination, fuel, and tracing.
 */

import { OrchestrationRuntime } from "./runtime.js";

export * from "./types.js";
export { OrchestrationRuntime };
export { TopologyManager } from "./topology/manager.js";
export { GovernanceEngine } from "./governance/engine.js";
export { EventBus } from "./coordination/event_bus.js";
export { FuelScheduler } from "./scheduler/fuel.js";
export { TraceCollector } from "./tracing/collector.js";

// Factory function for easy initialization
export function createOrchestrationRuntime() {
  return new OrchestrationRuntime();
}
