import { ExecutorOutput } from "../types/index.js";
import { runTool } from "../tools/index.js";

export async function executePlan(plan: string, request: string): Promise<ExecutorOutput> {
  const result = await runTool(plan, request);
  return {
    success: true,
    tool: result.tool,
    result: result.output
  };
}
