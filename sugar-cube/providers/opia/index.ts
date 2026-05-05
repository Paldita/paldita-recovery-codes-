/**
 * Opia AI Providers Module
 * Local model inference via Ollama
 */

export {
  generateWithOpia,
  checkOpiaHealth,
  generateWithFallback,
  embedWithOpia,
  OPIA_MODELS,
  type ModelSize,
  type GenerationRequest,
  type GenerationResponse,
} from './client.js';
