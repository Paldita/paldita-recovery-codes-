import type { AIGenerationResponse } from './providers.js';

export interface CostRate {
  provider: string;
  model?: string;
  costPerThousandTokensUsd: number;
}

export interface CostLedgerEntry {
  provider: string;
  model: string;
  tokensUsed: number;
  costUsd: number;
  taskId?: string;
  agentId?: string;
  timestamp: number;
}

const DEFAULT_RATES: CostRate[] = [
  { provider: 'ollama', costPerThousandTokensUsd: 0 },
  { provider: 'openai', costPerThousandTokensUsd: 0.03 },
  { provider: 'anthropic', costPerThousandTokensUsd: 0.015 },
  { provider: 'huggingface', costPerThousandTokensUsd: 0.01 },
];

export class ExecutionCostTracker {
  private ledger: CostLedgerEntry[] = [];

  constructor(
    private readonly rates: CostRate[] = DEFAULT_RATES,
    private readonly budgetUsd = Number.POSITIVE_INFINITY,
  ) {}

  estimate(provider: string, model: string | undefined, tokensUsed: number): number {
    const normalizedProvider = provider.toLowerCase();
    const normalizedModel = model?.toLowerCase();
    const rate =
      this.rates.find(
        (entry) =>
          entry.provider.toLowerCase() === normalizedProvider &&
          (!entry.model || entry.model.toLowerCase() === normalizedModel),
      ) ??
      this.rates.find((entry) => entry.provider.toLowerCase() === normalizedProvider) ??
      { costPerThousandTokensUsd: 0.03 };

    return (Math.max(tokensUsed, 0) / 1000) * rate.costPerThousandTokensUsd;
  }

  charge(response: AIGenerationResponse, meta: { taskId?: string; agentId?: string } = {}): CostLedgerEntry {
    const costUsd = this.estimate(response.provider, response.model, response.tokensUsed);
    const projected = this.getSpentUsd() + costUsd;
    if (projected > this.budgetUsd) {
      throw new Error(`Execution budget exceeded: ${projected.toFixed(6)} > ${this.budgetUsd.toFixed(6)} USD`);
    }

    const entry: CostLedgerEntry = {
      provider: response.provider,
      model: response.model,
      tokensUsed: response.tokensUsed,
      costUsd,
      taskId: meta.taskId,
      agentId: meta.agentId,
      timestamp: Date.now(),
    };
    this.ledger.push(entry);
    return entry;
  }

  getSpentUsd(): number {
    return this.ledger.reduce((sum, entry) => sum + entry.costUsd, 0);
  }

  getLedger(): CostLedgerEntry[] {
    return [...this.ledger];
  }
}
