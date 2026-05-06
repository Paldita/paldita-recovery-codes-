import { Agent, ExecutorOutput, PlannerOutput, ValidatorOutput } from "../types/index.js";
import { buildPlan } from "../core/planner.js";
import { executePlan } from "../core/executor.js";
import { validateResult } from "../core/validator.js";

export class PlannerAgent implements Agent {
  name = "PlannerAgent";

  async execute(input: string): Promise<string> {
    const plan = buildPlan(input);
    return JSON.stringify(plan);
  }

  async plan(input: string): Promise<PlannerOutput> {
    return buildPlan(input);
  }
}

export class ExecutorAgent implements Agent {
  name = "ExecutorAgent";

  async execute(input: string): Promise<string> {
    const parsed = JSON.parse(input) as { plan: string; request: string };
    const result = await executePlan(parsed.plan, parsed.request);
    return JSON.stringify(result);
  }

  async run(plan: string, request: string): Promise<ExecutorOutput> {
    return executePlan(plan, request);
  }
}

export class ValidatorAgent implements Agent {
  name = "ValidatorAgent";

  async execute(input: string): Promise<string> {
    const parsed = JSON.parse(input) as { result: string; plan: string };
    const validation = validateResult(parsed.result, parsed.plan);
    return JSON.stringify(validation);
  }

  async validate(result: string, plan: string): Promise<ValidatorOutput> {
    return validateResult(result, plan);
  }
}
