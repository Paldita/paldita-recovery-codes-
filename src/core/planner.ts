import type { PlannerOutput, Context } from "../types/index.js";
import type { MemoryEntry } from "../memory/types.js";
import { inferIntent, normalizeRequest } from "../tools/index.js";

export function buildPlan(
  request: string, 
  memoryContext: MemoryEntry[] = []
): PlannerOutput {
  const cleaned = normalizeRequest(request);
  const intent = inferIntent(cleaned);
  const plan = [] as string[];

  // Check memory for relevant patterns
  const hasRelevantMemory = memoryContext.length > 0;
  const relevantPatterns = memoryContext
    .filter(m => m.tags?.includes('procedure') || m.tags?.includes('pattern'))
    .slice(0, 3);

  if (cleaned.includes("summarize")) {
    plan.push("summarize");
  }

  if (cleaned.includes("translate") || cleaned.includes("translation")) {
    plan.push("translate");
  }

  if (cleaned.includes("analyze")) {
    plan.push("analyze");
  }

  // If we have relevant memory, add a recall step
  if (hasRelevantMemory && relevantPatterns.length > 0) {
    plan.unshift("recall");
  }

  if (plan.length === 0) {
    plan.push("execute");
  }

  return {
    intent,
    plan: plan.join(" -> ")
  };
}
