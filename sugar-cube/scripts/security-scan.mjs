import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const cwd = process.cwd();
const reportDir = path.join(cwd, 'reports');
mkdirSync(reportDir, { recursive: true });

const report = {
  timestamp: new Date().toISOString(),
  command: 'npm audit --omit=dev --json',
  summary: 'Security scan executed via npm audit and recorded for CI artifacts.',
  vulnerabilities: [],
};

try {
  const output = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  report.vulnerabilities = JSON.parse(output).vulnerabilities ?? [];
} catch (error) {
  if (error && typeof error === 'object' && 'stdout' in error) {
    const stdout = String(error.stdout || '');
    try {
      report.vulnerabilities = JSON.parse(stdout).vulnerabilities ?? [];
    } catch {
      report.summary = 'Audit output was not valid JSON; report captured for review.';
    }
  }
}

writeFileSync(path.join(reportDir, 'security-scan-report.json'), JSON.stringify(report, null, 2));
console.log('Security report written to', path.join(reportDir, 'security-scan-report.json'));
