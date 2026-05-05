import { generateWithFallback } from '../providers/opia/index.js';
import type { Pool } from 'pg';

export function createSugarCubeAgent(userId: string, pool?: Pool, opts?: any) {
  return {
    async execute(prompt: string) {
      const response = await generateWithFallback(
        { modelSize: 'smart', prompt, maxTokens: 400, temperature: 0.2 },
        userId,
        pool,
      );
      return (response.response ?? String(response));
    },
  };
}
