import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export interface PluginManifest {
  name: string;
  version: string;
  description?: string;
  entry?: string;
  hooks?: string[];
  capabilities?: string[];
  license?: string;
}

export interface PluginRegistrationContext {
  manifest: PluginManifest;
  pluginDir: string;
}

export interface LoadedPlugin {
  manifest: PluginManifest;
  path: string;
  hooks: Record<string, unknown>;
}

const DEFAULT_PLUGINS_ROOT = new URL('./', import.meta.url);

export async function discoverPlugins(rootDir: string | URL = DEFAULT_PLUGINS_ROOT): Promise<PluginManifest[]> {
  const resolvedRoot = typeof rootDir === 'string' ? path.resolve(rootDir) : path.resolve(rootDir.pathname);
  try {
    const entries = await fs.readdir(resolvedRoot, { withFileTypes: true });
    const manifests: PluginManifest[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const manifestPath = path.join(resolvedRoot, entry.name, 'manifest.json');
      try {
        const raw = await fs.readFile(manifestPath, 'utf8');
        const manifest = JSON.parse(raw) as PluginManifest;
        // record the plugin's directory name so loader can resolve files even if manifest.name differs
        (manifest as any).__pluginDir = entry.name;
        if (manifest && typeof manifest.name === 'string') {
          manifests.push(manifest);
        }
      } catch {
        // ignore plugin directories without a manifest
      }
    }
    return manifests.sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

export async function loadPlugins(rootDir: string | URL = DEFAULT_PLUGINS_ROOT): Promise<LoadedPlugin[]> {
  const resolvedRoot = typeof rootDir === 'string' ? path.resolve(rootDir) : path.resolve(rootDir.pathname);
  const manifests = await discoverPlugins(resolvedRoot);
  const loaded: LoadedPlugin[] = [];

  for (const manifest of manifests) {
    const dirName = (manifest as any).__pluginDir || manifest.name;
    const pluginDir = path.join(resolvedRoot, dirName);
    const entry = manifest.entry ? path.resolve(pluginDir, manifest.entry) : path.resolve(pluginDir, 'index.ts');
    const hooks: Record<string, unknown> = {};

    try {
      const resolvedEntry = entry.endsWith('.ts') || entry.endsWith('.js') ? entry : `${entry}.ts`;
      const moduleUrl = pathToFileURL(resolvedEntry).href;
      const mod = await import(moduleUrl);
      const registerFn = mod.register ?? mod.default?.register ?? mod.default;
      if (typeof registerFn === 'function') {
        const result = await registerFn({ manifest, pluginDir } as PluginRegistrationContext);
        if (result && typeof result === 'object') {
          const hookBag = (result as { hooks?: Record<string, unknown> }).hooks;
          if (hookBag && typeof hookBag === 'object') Object.assign(hooks, hookBag);
        }
      } else if (mod.hooks && typeof mod.hooks === 'object') {
        Object.assign(hooks, mod.hooks);
      }
    } catch (error) {
      hooks.error = error instanceof Error ? error.message : String(error);
    }

    loaded.push({ manifest, path: pluginDir, hooks });
  }

  return loaded;
}
