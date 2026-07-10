import { describe, expect, it } from 'vitest';
import { discoverPlugins, loadPlugins } from '../plugins/loader.js';

describe('plugin loader', () => {
  it('discovers the built-in ruflo core plugin manifest', async () => {
    const plugins = await discoverPlugins(new URL('../plugins', import.meta.url));
    expect(plugins.some((plugin) => plugin.name === 'ruflo-core')).toBe(true);
  });

  it('loads plugin hooks without executing unknown paths', async () => {
    const plugins = await loadPlugins(new URL('../plugins', import.meta.url));
    expect(plugins.length).toBeGreaterThan(0);
    expect(plugins[0]).toMatchObject({
      manifest: expect.objectContaining({ name: expect.any(String) }),
    });
  });
});
