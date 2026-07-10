/**
 * Multi-Provider AI Backend
 * 
 * Real connections to multiple AI providers.
 * - Ollama (local)
 * - OpenAI (remote)
 * - Claude (Anthropic)
 * - Open Source Models (HuggingFace)
 * - OpenClaw (custom agent framework)
 */

export interface AIProviderConfig {
  name?: string;
  enabled?: boolean;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  timeout?: number;
}

export interface AIGenerationRequest {
  prompt: string;
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
}

import { generateWithFallback, checkOpiaHealth } from '../providers/opia/index.js';
import type { ModelSize } from '../providers/opia/index.js';

export interface AIGenerationResponse {
  provider: string;
  model: string;
  output: string;
  tokensUsed: number;
  duration: number;
  cached: boolean;
}

export enum AIProviderType {
  OLLAMA = 'ollama',
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
  OPIA = 'opia',
  HUGGINGFACE = 'huggingface',
  OPENCLAW = 'openclaw',
  LOCAL_LLM = 'local_llm',
}

/**
 * Abstract provider interface
 */
export abstract class AIProvider {
  protected name: string;
  protected config: AIProviderConfig;

  constructor(name: string, config: AIProviderConfig) {
    this.name = name;
    this.config = config;
  }

  abstract canHandle(request: AIGenerationRequest): Promise<boolean>;
  abstract generate(request: AIGenerationRequest): Promise<AIGenerationResponse>;
  abstract healthCheck(): Promise<boolean>;

  getConfig(): AIProviderConfig {
    return this.config;
  }

  isEnabled(): boolean {
    return this.config.enabled === true;
  }
}

/**
 * Ollama local provider
 */
export class OllamaProvider extends AIProvider {
  constructor(config: AIProviderConfig = {}) {
    super(AIProviderType.OLLAMA, {
      ...config,
      name: config.name ?? 'Ollama',
      enabled: config.enabled ?? true,
      baseUrl: config.baseUrl || 'http://localhost:11434',
      model: config.model || 'phi',
      timeout: config.timeout || 30000,
    });
  }

  async canHandle(): Promise<boolean> {
    return this.isEnabled();
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(this.config.timeout || 30000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async generate(request: AIGenerationRequest): Promise<AIGenerationResponse> {
    const startTime = Date.now();

    const response = await fetch(`${this.config.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.config.model,
        prompt: request.systemPrompt ? `${request.systemPrompt}\n\n${request.prompt}` : request.prompt,
        stream: false,
        temperature: request.temperature || 0.7,
        top_p: request.topP || 0.9,
      }),
      signal: AbortSignal.timeout(this.config.timeout || 30000),
    });

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.statusText}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const output = (data.response as string) || '';
    const duration = Date.now() - startTime;

    return {
      provider: this.name,
      model: this.config.model || 'phi',
      output,
      tokensUsed: (Number(data.eval_count) || 0) + (Number(data.prompt_eval_count) || 0),
      duration,
      cached: false,
    };
  }
}

/**
 * OpenAI provider
 */
export class OpenAIProvider extends AIProvider {
  constructor(config: AIProviderConfig = {}) {
    super(AIProviderType.OPENAI, {
      ...config,
      name: config.name ?? 'OpenAI',
      enabled: config.enabled ?? !!config.apiKey,
      baseUrl: config.baseUrl || 'https://api.openai.com/v1',
      model: config.model || 'gpt-4-turbo',
      apiKey: config.apiKey,
      timeout: config.timeout || 60000,
    });
  }

  async canHandle(): Promise<boolean> {
    return this.isEnabled() && !!this.config.apiKey;
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${this.config.apiKey}` },
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async generate(request: AIGenerationRequest): Promise<AIGenerationResponse> {
    const startTime = Date.now();

    const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        messages: [
          ...(request.systemPrompt ? [{ role: 'system', content: request.systemPrompt }] : []),
          { role: 'user', content: request.prompt },
        ],
        max_tokens: request.maxTokens || 1024,
        temperature: request.temperature || 0.7,
        top_p: request.topP || 0.9,
      }),
      signal: AbortSignal.timeout(this.config.timeout || 60000),
    });

    if (!response.ok) {
      const error = (await response.json()) as Record<string, unknown>;
      throw new Error(`OpenAI error: ${JSON.stringify(error)}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const message = (data.choices as Array<Record<string, unknown>>)?.[0]?.message as Record<string, unknown>;
    const output = (message?.content as string) || '';
    const usage = data.usage as Record<string, unknown>;
    const duration = Date.now() - startTime;

    return {
      provider: this.name,
      model: this.config.model || 'gpt-4',
      output,
      tokensUsed: (Number(usage?.total_tokens) || 0),
      duration,
      cached: false,
    };
  }
}

/**
 * Opia local model provider
 */
export class OpiaProvider extends AIProvider {
  private readonly modelSize: ModelSize;

  constructor(config: AIProviderConfig = {}) {
    const modelSize = (config.model as ModelSize) || 'fast';
    super(AIProviderType.OPIA, {
      ...config,
      name: config.name ?? 'Opia',
      enabled: config.enabled ?? true,
      baseUrl: config.baseUrl || 'http://localhost:11434',
      model: modelSize,
      timeout: config.timeout || 30000,
    });
    this.modelSize = modelSize;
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
    const prompt = request.systemPrompt ? `${request.systemPrompt}\n\n${request.prompt}` : request.prompt;
    const response = await generateWithFallback(
      {
        prompt,
        modelSize: this.modelSize,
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

/**
 * Anthropic Claude provider
 */
export class AnthropicProvider extends AIProvider {
  constructor(config: AIProviderConfig = {}) {
    super(AIProviderType.ANTHROPIC, {
      ...config,
      name: config.name ?? 'Anthropic',
      enabled: config.enabled ?? !!config.apiKey,
      baseUrl: config.baseUrl || 'https://api.anthropic.com/v1',
      model: config.model || 'claude-3-5-sonnet-latest',
      apiKey: config.apiKey,
      timeout: config.timeout || 60000,
    });
  }

  async canHandle(): Promise<boolean> {
    return this.isEnabled() && !!this.config.apiKey;
  }

  async healthCheck(): Promise<boolean> {
    return this.canHandle();
  }

  async generate(request: AIGenerationRequest): Promise<AIGenerationResponse> {
    const startTime = Date.now();

    const response = await fetch(`${this.config.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.config.apiKey ?? '',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.config.model,
        max_tokens: request.maxTokens || 1024,
        temperature: request.temperature || 0.7,
        top_p: request.topP || 0.9,
        ...(request.systemPrompt ? { system: request.systemPrompt } : {}),
        messages: [{ role: 'user', content: request.prompt }],
      }),
      signal: AbortSignal.timeout(this.config.timeout || 60000),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Anthropic error: ${response.status} ${errorText}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const content = data.content as Array<Record<string, unknown>> | undefined;
    const output = content
      ?.map((part) => (typeof part.text === 'string' ? part.text : ''))
      .filter(Boolean)
      .join('\n') ?? '';
    const usage = data.usage as Record<string, unknown> | undefined;
    const duration = Date.now() - startTime;

    return {
      provider: this.name,
      model: this.config.model || 'claude-3-5-sonnet-latest',
      output,
      tokensUsed: (Number(usage?.input_tokens) || 0) + (Number(usage?.output_tokens) || 0),
      duration,
      cached: false,
    };
  }
}

/**
 * Multi-provider fallback orchestrator
 */
export class AIProviderOrchestrator {
  private providers: AIProvider[] = [];
  private primaryProvider?: AIProvider;

  addProvider(provider: AIProvider): void {
    this.providers.push(provider);
    if (!this.primaryProvider && provider.isEnabled()) {
      this.primaryProvider = provider;
    }
  }

  private async sortProvidersByHealth(providers: AIProvider[]): Promise<AIProvider[]> {
    const statuses = await Promise.all(
      providers.map(async (provider) => ({
        provider,
        healthy: await provider.healthCheck().catch(() => false),
      })),
    );

    const healthyProviders = statuses.filter((item) => item.healthy).map((item) => item.provider);
    const fallbackProviders = statuses.filter((item) => !item.healthy).map((item) => item.provider);
    return [...healthyProviders, ...fallbackProviders];
  }

  async generate(request: AIGenerationRequest): Promise<AIGenerationResponse> {
    const enabledProviders = this.providers.filter((p) => p.isEnabled());

    if (enabledProviders.length === 0) {
      throw new Error('No enabled AI providers configured');
    }

    const orderedProviders = await this.sortProvidersByHealth(enabledProviders);
    if (!this.primaryProvider || !this.primaryProvider.isEnabled() || orderedProviders[0] !== this.primaryProvider) {
      this.primaryProvider = orderedProviders[0];
    }

    for (const provider of orderedProviders) {
      try {
        const response = await provider.generate(request);
        return response;
      } catch (err) {
        console.warn(`Provider ${provider.getConfig().name} failed:`, err);
      }
    }

    throw new Error('All AI providers failed');
  }

  async healthCheck(): Promise<Record<string, boolean>> {
    const status: Record<string, boolean> = {};

    for (const provider of this.providers) {
      const providerName = provider.getConfig().name ?? provider.constructor.name;
      try {
        status[providerName] = await provider.healthCheck();
      } catch {
        status[providerName] = false;
      }
    }

    return status;
  }

  getEnabledProviders(): AIProvider[] {
    return this.providers.filter((p) => p.isEnabled());
  }
}

/**
 * Factory for creating provider instances
 */
export class AIProviderFactory {
  static createOllama(baseUrl?: string, model?: string): OllamaProvider {
    return new OllamaProvider({ baseUrl, model });
  }

  static createOpenAI(apiKey: string, model?: string): OpenAIProvider {
    return new OpenAIProvider({ apiKey, model });
  }

  static createAnthropic(apiKey: string, model?: string): AnthropicProvider {
    return new AnthropicProvider({ apiKey, model });
  }

  static createOpia(model?: string, baseUrl?: string, enabled = true): OpiaProvider {
    return new OpiaProvider({ model: model || 'fast', baseUrl: baseUrl || 'http://localhost:11434', enabled });
  }

  static createOrchestrator(): AIProviderOrchestrator {
    return new AIProviderOrchestrator();
  }

  static createFromEnv(env: NodeJS.ProcessEnv = process.env): AIProviderOrchestrator {
    const orchestrator = new AIProviderOrchestrator();
    const priority = (env.AI_PROVIDER_PRIORITY ?? 'openai,anthropic,ollama,opia')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);

    const providers: Record<string, AIProvider> = {
      ollama: this.createOllama(env.OLLAMA_URL || 'http://localhost:11434', env.OLLAMA_MODEL || 'phi'),
      openai: this.createOpenAI(env.OPENAI_API_KEY || '', env.OPENAI_MODEL || 'gpt-4-turbo'),
      anthropic: this.createAnthropic(env.ANTHROPIC_API_KEY || '', env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest'),
      opia: this.createOpia(env.OPIA_MODEL || 'fast', env.OPIA_URL || 'http://localhost:11434', env.OPIA_ENABLED !== 'false'),
    };

    for (const key of priority) {
      const provider = providers[key];
      if (provider) orchestrator.addProvider(provider);
    }
    for (const [key, provider] of Object.entries(providers)) {
      if (!priority.includes(key)) orchestrator.addProvider(provider);
    }

    return orchestrator;
  }
}

