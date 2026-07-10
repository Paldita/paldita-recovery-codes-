import type { PluginManifest, PluginRegistrationContext } from '../loader.js';

export const manifest: PluginManifest = {
  name: 'legacy-core',
  version: '0.1.0',
  description: 'Deprecated legacy plugin placeholder (neutralized).',
  entry: './index.ts',
  hooks: ['health', 'migrations'],
  capabilities: ['plugin-discovery', 'health-check', 'migrations'],
  license: 'MIT-compatible',
};

export async function register(_context: PluginRegistrationContext): Promise<{ hooks: Record<string, unknown> }> {
  return {
    hooks: {
      health: async () => ({ ok: true, plugin: manifest.name, status: 'healthy', deprecated: true }),
      migrations: async () => ({ ok: true, plugin: manifest.name, applied: [] }),
    },
  };
}

export default register;
