/**
 * OPIA AI: Local Model Provider Integration
 * 
 * Connects to Ollama (localhost:11434) for local model inference
 * Models: Fast (Phi-4, 0.3-0.5s, 1 fuel), Smart (Qwen 32B, 2-4s, 5 fuel),
 *         Deep (Deepseek V3, 5-10s, 15 fuel)
 * Fallback chain: Fast -> Smart -> Deep -> Gemini free -> Claude emergency
 */

import type { Pool } from 'pg';

export type ModelSize = 'fast' | 'smart' | 'deep' | 'voice' | 'vision';

export interface OpiaModelConfig {
  name: string;
  endpoint: string; // localhost:11434/api/generate
  modelName: string; // 'phi', 'qwen2.5-coder:32b', 'deepseek-v3'
  responseTimeMs: [number, number]; // [min, max]
  fuelCost: number;
  contextWindow: number;
}

export interface GenerationRequest {
  prompt: string;
  modelSize: ModelSize;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
}

export interface GenerationResponse {
  model: string;
  response: string;
  tokensGenerated: number;
  tokensPrompt: number;
  responseTimeMs: number;
  fuelUsed: number;
}

export const OPIA_MODELS: Record<ModelSize, OpiaModelConfig> = {
  fast: {
    name: 'Opia Fast',
    endpoint: 'http://localhost:11434/api/generate',
    modelName: 'phi',
    responseTimeMs: [300, 500],
    fuelCost: 1,
    contextWindow: 2048,
  },
  smart: {
    name: 'Opia Smart',
    endpoint: 'http://localhost:11434/api/generate',
    modelName: 'qwen2.5-coder:32b',
    responseTimeMs: [2000, 4000],
    fuelCost: 5,
    contextWindow: 32768,
  },
  deep: {
    name: 'Opia Deep',
    endpoint: 'http://localhost:11434/api/generate',
    modelName: 'deepseek-v3',
    responseTimeMs: [5000, 10000],
    fuelCost: 15,
    contextWindow: 131072,
  },
  voice: {
    name: 'Opia Voice',
    endpoint: 'http://localhost:11434/api/audio/transcribe',
    modelName: 'whisper',
    responseTimeMs: [1000, 5000],
    fuelCost: 2, // per minute
    contextWindow: 128000,
  },
  vision: {
    name: 'Opia Vision',
    endpoint: 'http://localhost:11434/api/generate',
    modelName: 'llava:1.6',
    responseTimeMs: [2000, 8000],
    fuelCost: 10, // per image
    contextWindow: 4096,
  },
};

/**
 * Generate response using Opia AI models via local Ollama
 * Integrates with fuel system for cost tracking
 */
export async function generateWithOpia(
  request: GenerationRequest,
  userId: string,
  pool?: Pool,
): Promise<GenerationResponse> {
  const config = OPIA_MODELS[request.modelSize];

  try {
    if (pool) {
      const fuelResult = await pool.query(
        'SELECT fuel_balance FROM user_accounts WHERE id = $1',
        [userId],
      );

      if (fuelResult.rows.length === 0 || fuelResult.rows[0].fuel_balance < config.fuelCost) {
        throw new Error(
          `Insufficient fuel: need ${config.fuelCost}, have ${fuelResult.rows[0]?.fuel_balance ?? 0}`,
        );
      }
    }

    // Call Ollama
    const startTime = Date.now();
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.modelName,
        prompt: request.systemPrompt
          ? `${request.systemPrompt}\n\n${request.prompt}`
          : request.prompt,
        stream: false,
        temperature: request.temperature ?? 0.7,
      }),
    });

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.statusText}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const responseTimeMs = Date.now() - startTime;
    const text = extractOpiaResponse(data);

    return {
      model: config.name,
      response: text,
      tokensGenerated: Number(data.eval_count ?? 0),
      tokensPrompt: Number(data.prompt_eval_count ?? 0),
      responseTimeMs,
      fuelUsed: config.fuelCost,
    };
  } catch (err) {
    throw new Error(`Opia generation failed: ${String(err)}`);
  }
}

function extractOpiaResponse(data: Record<string, unknown>): string {
  if (typeof data.response === 'string' && data.response.trim()) {
    return data.response.trim();
  }

  if (typeof data.output === 'string' && data.output.trim()) {
    return data.output.trim();
  }

  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim();
  }

  const result = data.result as Record<string, unknown> | undefined;
  if (result) {
    if (typeof result.output_text === 'string' && result.output_text.trim()) {
      return result.output_text.trim();
    }

    if (Array.isArray(result.outputs)) {
      return result.outputs
        .map((output) => {
          if (!output || typeof output !== 'object') return '';
          const obj = output as Record<string, unknown>;
          if (typeof obj.content === 'string') return obj.content;
          if (typeof obj.text === 'string') return obj.text;
          return '';
        })
        .filter(Boolean)
        .join('\n')
        .trim();
    }
  }

  return JSON.stringify(data, null, 2);
}

/**
 * Check if Ollama is running and models are loaded
 */
export async function checkOpiaHealth(): Promise<{
  available: boolean;
  models: string[];
  error?: string;
}> {
  try {
    const response = await fetch('http://localhost:11434/api/tags');
    const data = (await response.json()) as Record<string, unknown>;
    return {
      available: true,
      models: Array.isArray(data.models)
        ? (data.models as Array<Record<string, unknown>>).map((m) => String(m.name ?? ''))
        : [],
    };
  } catch (err) {
    return {
      available: false,
      models: [],
      error: String(err),
    };
  }
}

/**
 * Fallback chain: Try models in order until one succeeds
 */
export async function generateWithFallback(
  request: GenerationRequest,
  userId: string,
  pool?: Pool,
): Promise<GenerationResponse> {
  const chain: ModelSize[] = ['fast', 'smart', 'deep'];

  for (const modelSize of chain) {
    try {
      return await generateWithOpia({ ...request, modelSize }, userId, pool);
    } catch (err) {
      console.warn(`Model ${modelSize} failed:`, err);
      continue;
    }
  }

  throw new Error('All Opia models failed, no fallback available');
}

/**
 * Generate an embedding for a given text using local Ollama embedding endpoint.
 * Returns a numeric array representing the embedding.
 */
export async function embedWithOpia(input: string, modelName = 'nomic-embed-text'): Promise<number[]> {
  const endpoint = 'http://localhost:11434/api/embeddings';
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: modelName, input }),
    });
    if (!res.ok) throw new Error(`Ollama embeddings failed: ${res.status} ${res.statusText}`);
    const data = await res.json();

    // Ollama embeddings response shapes vary; support common shapes
    // preferred: { embeddings: [[...]] } or { embedding: [...] }
    if (Array.isArray((data as any).embeddings) && Array.isArray((data as any).embeddings[0])) {
      return (data as any).embeddings[0].map((n: any) => Number(n));
    }
    if (Array.isArray((data as any).embedding)) {
      return (data as any).embedding.map((n: any) => Number(n));
    }
    throw new Error('Unexpected embeddings response shape');
  } catch (err) {
    throw new Error(`embedWithOpia failed: ${String(err)}`);
  }
}
