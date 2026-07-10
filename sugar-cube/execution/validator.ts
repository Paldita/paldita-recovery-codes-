import { ValidatorOutput } from "../types/index.js";

export function validateResult(result: string, plan: string): ValidatorOutput {
  const normalizedResult = result.trim();
  const errors: string[] = [];

  if (!normalizedResult) {
    errors.push("Execution returned an empty result.");
  }

  if (plan.includes("summarize") && normalizedResult.length < 20) {
    errors.push("Summary appears too short for the requested operation.");
  }

  if (plan.includes("translate") && normalizedResult.length === 0) {
    errors.push("Translation result is empty.");
  }

  return {
    valid: errors.length === 0,
    errors,
    summary: errors.length === 0 ? "Result passes deterministic validation." : "Validation failed with issues."
  };
}
