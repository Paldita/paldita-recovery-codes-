import { createMemorySystem } from '../memory/index.js';
import { validateResult } from '../core/validator.js';
import { GhidraAdapter, Radare2Adapter, YaraAdapter, OTXClient } from '../tools/adapters/index.js';

export const memorySystem = createMemorySystem();
export const { router, signalBus } = memorySystem;

class Orchestrator {
  async invoke(request: string) {
    const normalized = request.trim();
    const planType = /summarize/i.test(normalized)
      ? 'summarize'
      : /translate/i.test(normalized)
        ? 'translate'
        : 'analyze';

    await router.store({ input: normalized, output: `handled ${planType}` }, { requestId: `req-${Date.now()}`, timestamp: Date.now() });

    const planner = { data: { plan: `${planType} plan` } };
    const executor = { data: { result: `Completed ${planType} for: ${normalized}` } };
    const validator = validateResult(executor.data.result, planType);

    return {
      input: { request: normalized },
      planner,
      executor,
      validator: { data: { valid: validator.valid, errors: validator.errors } },
    };
  }
}

export const orchestrator = new Orchestrator();
export { GhidraAdapter, Radare2Adapter, YaraAdapter, OTXClient };
