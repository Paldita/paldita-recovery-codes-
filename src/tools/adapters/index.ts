// filepath: src/tools/adapters/index.ts
export interface ToolAdapter {
  name: string;
  execute(input: AdapterInput): Promise<AdapterOutput>;
}

export interface AdapterInput {
  command?: string;
  rule?: string;
  query?: string;
  options?: Record<string, unknown>;
}

export interface AdapterOutput {
  success: boolean;
  data?: unknown;
  error?: string;
  metadata?: {
    duration: number;
    tool: string;
  };
}

// Re-export all adapters
export { GhidraAdapter } from './ghidra.js';
export { Radare2Adapter } from './radare2.js';
export { YaraAdapter } from './yara.js';
export { OTXClient } from './otx.js';
export { GodotAdapter, type ParsedError } from './godot.js';