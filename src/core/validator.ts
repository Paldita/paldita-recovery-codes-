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

  if (plan.includes("translate") && !normalizedResult.toLowerCase().includes("translated")) {
    errors.push("Translation result does not include the expected marker.");
  }

  return {
    valid: errors.length === 0,
    errors,
    summary: errors.length === 0 ? "Result passes deterministic validation." : "Validation failed with issues."
  };
}
