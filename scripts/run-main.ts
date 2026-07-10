import { createMainEngine, startMainEngine } from '../sugar-cube/main-engine';

async function main() {
  const port = Number(process.env.PORT || 3000);
  const engine = await createMainEngine({ port, host: '127.0.0.1', version: 'phase3', environment: process.env.NODE_ENV || 'development' });
  await startMainEngine(engine, port);
}

main().catch((err) => {
  console.error('Failed to start main engine:', err);
  process.exit(1);
});
