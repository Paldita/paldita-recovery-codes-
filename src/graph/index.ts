import { entrypoint, task } from "@langchain/langgraph";
import { MemorySaver } from "@langchain/langgraph-checkpoint";
import type { ExecutorOutput, GraphResult, PlannerOutput, ValidatorOutput, Context } from "../types/index.js";
import { buildPlan } from "../core/planner.js";
import { executePlan } from "../core/executor.js";
import { validateResult } from "../core/validator.js";
import { logEvent } from "../utils/logger.js";
import { createMemorySystem } from "../memory/index.js";
import type { MemoryEntry } from "../memory/types.js";

// Initialize memory system
const memorySystem = createMemorySystem();
const { router, signalBus } = memorySystem;

// Generate request ID
function generateRequestId(): string {
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

// Memory retrieval task - runs BEFORE planning
const memoryTask = task(
  "memory",
  async (request: string): Promise<{ context: MemoryEntry[]; requestId: string }> => {
    const requestId = generateRequestId();
    logEvent("memory.start", { request, requestId });

    const ctx: Context = {
      requestId,
      timestamp: Date.now()
    };

    // Retrieve from all memory layers
    const memoryResults = await router.retrieve(request, ctx, { limit: 20 });

    logEvent("memory.complete", { 
      requestId, 
      resultCount: memoryResults.length,
      layers: router.getLayerNames()
    });

    return { context: memoryResults, requestId };
  }
);

// Planner task - uses memory context
const plannerTask = task(
  "planner",
  async ({ request, memoryContext }: { request: string; memoryContext: MemoryEntry[] }): Promise<PlannerOutput> => {
    logEvent("planner.start", { request, memoryEntries: memoryContext.length });
    const plan = buildPlan(request, memoryContext);
    logEvent("planner.complete", { plan: plan.plan, intent: plan.intent });
    return plan;
  }
);

// Executor task
const executorTask = task(
  "executor",
  async ({ plan, request }: { plan: string; request: string }): Promise<ExecutorOutput> => {
    logEvent("executor.start", { plan, request });
    const execution = await executePlan(plan, request);
    logEvent("executor.complete", { tool: execution.tool, resultLength: execution.result.length });
    return execution;
  }
);

// Validator task
const validatorTask = task(
  "validator",
  async ({ result, plan }: { result: string; plan: string }): Promise<ValidatorOutput> => {
    logEvent("validator.start", { plan });
    const validation = validateResult(result, plan);
    logEvent("validator.complete", { valid: validation.valid, errors: validation.errors });
    return validation;
  }
);

// Feedback task - runs AFTER output
const feedbackTask = task(
  "feedback",
  async ({ result, plan, requestId }: { result: string; plan: string; requestId: string }): Promise<{ stored: boolean }> => {
    logEvent("feedback.start", { requestId });

    const ctx: Context = {
      requestId,
      timestamp: Date.now()
    };

    // Store the result in memory layers
    await router.store({ input: plan, output: result }, ctx);

    logEvent("feedback.complete", { requestId });
    return { stored: true };
  }
);

// Main orchestrator with memory integration
export const orchestrator = entrypoint(
  {
    name: "openclaw-sugar-orchestrator",
    checkpointer: new MemorySaver()
  },
  async (request: string): Promise<GraphResult> => {
    logEvent("orchestrator.start", { request });

    // Step 1: Retrieve memory context BEFORE planning
    const memory = await memoryTask(request);

    // Step 2: Plan with memory context
    const planner = await plannerTask({ 
      request, 
      memoryContext: memory.context 
    });

    // Step 3: Execute the plan
    const executor = await executorTask({ 
      plan: planner.plan, 
      request 
    });

    // Step 4: Validate the result
    const validator = await validatorTask({ 
      result: executor.result, 
      plan: planner.plan 
    });

    // Step 5: Feedback loop - store result for future memory
    await feedbackTask({ 
      result: executor.result, 
      plan: planner.plan,
      requestId: memory.requestId
    });

    const result: GraphResult = {
      input: { request },
      planner: { agent: "PlannerAgent", data: planner },
      executor: { agent: "ExecutorAgent", data: executor },
      validator: { agent: "ValidatorAgent", data: validator }
    };

    logEvent("orchestrator.complete", {
      plan: planner.plan,
      tool: executor.tool,
      valid: validator.valid,
      memoryUsed: memory.context.length
    });

    return result;
  }
);

// Export memory system components for external access
export { memorySystem, router, signalBus };
