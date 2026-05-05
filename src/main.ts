import { orchestrator } from "./graph/index.js";
import { logEvent } from "./utils/logger.js";

async function main() {
  const request = process.argv.slice(2).join(" ").trim();

  if (!request) {
    console.error("Usage: npm start -- <user request>");
    process.exit(1);
  }

  logEvent("startup", { request });

  try {
    const result = await orchestrator.invoke(request);
    console.log(JSON.stringify(result, null, 2));
    logEvent("shutdown", { valid: result.validator.data?.valid ?? false });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    logEvent("orchestrator.failure", { message: err.message, stack: err.stack });
    console.error(err.message);
    process.exit(1);
  }
}

main();
