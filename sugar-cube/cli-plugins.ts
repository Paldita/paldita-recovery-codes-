import { loadPlugins } from './plugins/loader.js';

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'list';
  const plugins = await loadPlugins(new URL('./plugins', import.meta.url));

  if (command === 'status') {
    for (const plugin of plugins) {
      const status = plugin.hooks?.health ? 'healthy' : 'idle';
      console.log(`${plugin.manifest.name}: ${status}`);
    }
    return;
  }

  console.log('Registered plugins:');
  for (const plugin of plugins) {
    console.log(`- ${plugin.manifest.name} ${plugin.manifest.version} :: ${plugin.manifest.description ?? 'no description'}`);
  }
}

void main().catch((error) => {
  console.error('Plugin CLI failed:', error);
  process.exitCode = 1;
});
