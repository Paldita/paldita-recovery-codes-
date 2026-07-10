import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const cwd = process.cwd();
const reportDir = path.join(cwd, 'reports');
mkdirSync(reportDir, { recursive: true });

const packageJsonPath = path.join(cwd, 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
const distDir = path.join(cwd, 'dist');
const entrypointCandidates = ['index.js', 'cli.js', 'runtime.js'];
const entrypointPresent = entrypointCandidates.some((file) => existsSync(path.join(distDir, file)));

const checks = {
  artifactsPresent: existsSync(distDir) && entrypointPresent,
  versionStamped: Boolean(packageJson.version && packageJson.version.trim().length > 0),
  manifestPresent: existsSync(packageJsonPath),
};

const report = {
  timestamp: new Date().toISOString(),
  version: packageJson.version ?? '0.1.0',
  checks,
  status: Object.values(checks).every(Boolean) ? 'ok' : 'failed',
};

writeFileSync(path.join(reportDir, 'release-validation.json'), JSON.stringify(report, null, 2));
console.log('Release validation report written to', path.join(reportDir, 'release-validation.json'));
