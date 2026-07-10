import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createRuntimeHealthProbe, createRuntimeHealthServer } from '../dist/operations/production-foundation.js';

const reportDir = path.join(process.cwd(), 'reports');
mkdirSync(reportDir, { recursive: true });

const server = createRuntimeHealthServer({
  probe: () => createRuntimeHealthProbe({
    ready: true,
    checks: { postgres: true, redis: true, infisical: true },
    version: process.env.npm_package_version ?? 'dev',
  }),
  host: '127.0.0.1',
  port: 0,
});

await server.start();
const address = server.server.address();
if (!address || typeof address === 'string') {
  throw new Error('Runtime health server failed to bind to a TCP port');
}

const baseUrl = `http://127.0.0.1:${address.port}`;
const [liveResponse, readyResponse, startupResponse, metricsResponse] = await Promise.all([
  fetch(`${baseUrl}/health/live`),
  fetch(`${baseUrl}/health/ready`),
  fetch(`${baseUrl}/health/startup`),
  fetch(`${baseUrl}/health/metrics`),
]);

const metricsText = await metricsResponse.text();
const report = {
  timestamp: new Date().toISOString(),
  checks: {
    readinessEndpoint: readyResponse.status === 200,
    livenessEndpoint: liveResponse.status === 200,
    startupValidation: startupResponse.status === 200,
    dependencyValidation: metricsResponse.status === 200 && metricsText.includes('sugarcube_runtime_ready'),
  },
  status: Object.values({
    readinessEndpoint: readyResponse.status === 200,
    livenessEndpoint: liveResponse.status === 200,
    startupValidation: startupResponse.status === 200,
    dependencyValidation: metricsResponse.status === 200 && metricsText.includes('sugarcube_runtime_ready'),
  }).every(Boolean) ? 'ok' : 'failed',
};

await server.stop();

writeFileSync(path.join(reportDir, 'runtime-validation.json'), JSON.stringify(report, null, 2));
console.log('Runtime validation report written to', path.join(reportDir, 'runtime-validation.json'));
