import type { PluginManifest, PluginRegistrationContext } from '../loader.js';

export const manifest: PluginManifest = {
  name: 'platform-core',
  version: '0.1.0',
  description: 'Core platform plugin providing health, migrations, and admin hooks.',
  entry: './index.ts',
  hooks: ['health', 'migrations', 'admin'],
  capabilities: ['plugin-discovery', 'health-check', 'migrations'],
  license: 'MIT-compatible',
};

export async function register(_context: PluginRegistrationContext): Promise<{ hooks: Record<string, unknown> }> {
  return {
    hooks: {
      health: async () => ({ ok: true, plugin: manifest.name, status: 'healthy' }),
      migrations: async () => ({ ok: true, plugin: manifest.name, applied: [] }),
      admin: async () => ({ ok: true, plugin: manifest.name, registered: true }),
    },
  };
}

export default register;
