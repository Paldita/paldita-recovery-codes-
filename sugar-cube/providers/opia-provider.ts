import {
  AIProvider,
  AIProviderConfig,
  AIGenerationRequest,
  AIGenerationResponse,
} from '../execution/providers.js';
import { generateWithFallback, checkOpiaHealth } from './opia/index.js';

export class OpiaProvider extends AIProvider {
  constructor(config: Partial<AIProviderConfig> = {}) {
    super('opia', {
      name: 'Opia',
      enabled: true,
      baseUrl: config.baseUrl || process.env.OLLAMA_URL || 'http://localhost:11434',
      timeout: config.timeout || 30000,
      model: config.model || 'phi',
      ...config,
    });
  }

  async canHandle(): Promise<boolean> {
    return this.isEnabled();
  }

  async healthCheck(): Promise<boolean> {
    try {
      const health = await checkOpiaHealth();
      return health.available;
    } catch {
      return false;
    }
  }

  async generate(request: AIGenerationRequest): Promise<AIGenerationResponse> {
    const prompt = request.systemPrompt
      ? `${request.systemPrompt}\n\n${request.prompt}`
      : request.prompt;
    const response = await generateWithFallback(
      {
        prompt,
        modelSize: 'fast',
        maxTokens: request.maxTokens,
        temperature: request.temperature,
      },
      process.env.SYSTEM_USER_ID || 'system',
    );

    return {
      provider: this.name,
      model: response.model,
      output: response.response,
      tokensUsed: response.tokensGenerated + response.tokensPrompt,
      duration: response.responseTimeMs,
      cached: false,
    };
  }
}
