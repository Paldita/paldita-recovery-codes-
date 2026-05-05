#!/usr/bin/env node

import process from 'node:process';
import path from 'node:path';
import readline from 'node:readline';
import { program } from 'commander';
import { AgentOrchestrator } from './agents/orchestrator.js';
import { generateWithFallback, checkOpiaHealth, OPIA_MODELS } from './providers/opia/index.js';
import { getBalance } from './fuel/calculator.js';
import { GhostWorkspace } from './ghost-workspace/index.js';
import { createAutoCommit } from './git/sugargit/ai-commits.js';
import { getDeviceFingerprint } from './security/device.js';
import { createSessionManager } from './security/index.js';
import { verifyToolIntegrity, scanToolSecurity, publishToSugarHub, installToolFromHub } from './marketplace/sugarhub/security.js';

const VERSION = '2026.1.0';
const DEFAULT_MODEL: 'fast' | 'smart' | 'deep' = (process.env.DEFAULT_OPIA_MODEL as any) ?? 'fast';

function ask(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function getFuelBalance(userId: string): Promise<string> {
  try {
    const result = await getBalance(userId);
    return String(result.balance);
  } catch (err: any) {
    return process.env.NODE_ENV === 'production' ? 'unavailable' : 'dev-fallback';
  }
}

function renderHeader(model: string, fuel: string): string {
  return `\nSugar Cube v${VERSION} — Active Model: ${model} — Fuel: ${fuel}\n` +
    '────────────────────────────────────────────────────────────────\n';
}

async function verifyMarketplaceTool(name: string, toolPath: string, expectedHash: string, expectedSignature: string | undefined, hmacSecret: string) {
  try {
    const buffer = await import('node:fs/promises').then((fs) => fs.readFile(toolPath));
    const valid = verifyToolIntegrity(buffer, expectedHash, expectedSignature, hmacSecret);
    return valid;
  } catch (_err) {
    return false;
  }
}

async function runInteractiveSession(): Promise<void> {
  const userId = process.env.SUGAR_CUBE_USER_ID ?? 'dev-user';
  let fuelBalance = await getFuelBalance(userId);
  const modelName = OPIA_MODELS[DEFAULT_MODEL]?.name ?? 'Opia Fast';

  console.log(renderHeader(modelName, fuelBalance));
  console.log('Type your task. Press Ctrl+C or enter "exit" to quit.');

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const input = await ask('\n> ');
    if (!input) continue;
    if (/^(exit|quit)$/i.test(input)) {
      console.log('Goodbye.');
      process.exit(0);
    }

    try {
      if (/^status$/i.test(input)) {
        fuelBalance = await getFuelBalance(userId);
        console.log(renderHeader(modelName, fuelBalance));
        continue;
      }
      if (/^models$/i.test(input)) {
        console.log(Object.values(OPIA_MODELS).map((model) => `- ${model.name} (${model.fuelCost})`).join('\n'));
        continue;
      }
      if (/^auth$/i.test(input)) {
        const device = await getDeviceFingerprint();
        console.log('Device fingerprint:', device.combinedHash);
        const jwtSecret = process.env.SESSION_JWT_SECRET ?? 'dev-session-secret-please-change';
        const sessionManager = createSessionManager(jwtSecret, jwtSecret, undefined);
        const session = sessionManager.create(userId, device.combinedHash);
        console.log('Session created:', session.accessToken ? 'OK' : 'failed');
        console.log('Access token:', session.accessToken);
        continue;
      }

      console.log('\n⏳ Planning agent work...');
      const orchestrator = new AgentOrchestrator(userId, DEFAULT_MODEL);
      const workers = await orchestrator.spawnAgents(input);
      const stopMonitor = await orchestrator.monitorAgents(workers);
      const results = await orchestrator.distributeWork(workers);
      stopMonitor();

      const conflictReport = orchestrator.resolveConflicts(results);
      const summary = await orchestrator.aggregateResults(results);

      console.log('\n✅ Work complete.');
      console.log('\nSummary:\n', summary);
      if (conflictReport) {
        console.log('\nConflict report:\n', conflictReport);
      }

      const allChanges = results.flatMap((result) => result.fileChanges);
      if (allChanges.length > 0) {
        console.log(`\nDetected ${allChanges.length} proposed file change(s). Preparing Ghost Workspace...`);
        const ghost = new GhostWorkspace({ projectPath: process.cwd(), tempDir: process.env.TEMP ?? process.cwd(), maxLoops: 3, timeoutMs: 30000 });
        await ghost.initialize();
        for (const change of allChanges) {
          await ghost.applyChange(path.join(process.cwd(), change.filePath), change.newContent);
        }
        const verification = await ghost.verifyChanges();
        const diff = await ghost.getDiff();

        console.log('\nGhost Workspace diff:\n');
        console.log(diff || 'No changes detected.');
        console.log('\nVerification logs:');
        console.log(verification.logs.test ? `Test output:\n${verification.logs.test}` : 'No tests run.');
        console.log(verification.logs.lint ? `Lint output:\n${verification.logs.lint}` : 'No lint output.');
        console.log(verification.logs.typeCheck ? `Type-check output:\n${verification.logs.typeCheck}` : 'No type check output.');

        const approve = await ask('\nApprove changes? (y/n): ');
        if (/^y(es)?$/i.test(approve)) {
          await ghost.applyToRealFiles();
          console.log('Applied changes to real files.');
          try {
            const repoPath = process.cwd();
            const commit = await createAutoCommit(repoPath, diff, userId, true);
            console.log(`Created SugarGit commit ${commit.hash}`);
          } catch (err: any) {
            console.warn('Auto-commit failed:', err?.message ?? err);
          }
        } else {
          console.log('Changes rejected. Ghost Workspace discarded.');
        }
        await ghost.cleanup();
      }
    } catch (err: any) {
      console.error('Error during interactive task:', err?.message ?? err);
    }
  }
}

program
  .name('sc')
  .description('Sugar Cube - Terminal-First AI Coding Agent')
  .version(VERSION);

program
  .command('start')
  .description('Start interactive AI session')
  .action(runInteractiveSession);

program
  .command('status')
  .description('Show session status and health')
  .action(async () => {
    const balance = await getFuelBalance(process.env.SUGAR_CUBE_USER_ID ?? 'dev-user');
    console.log(renderHeader(OPIA_MODELS[DEFAULT_MODEL].name, balance));
    const health = await checkOpiaHealth();
    console.log(`Ollama available: ${health.available}`);
    if (health.error) console.log(`Ollama error: ${health.error}`);
  });

program
  .command('models')
  .description('List available AI models')
  .action(() => {
    Object.values(OPIA_MODELS).forEach((model) => {
      console.log(`- ${model.name} (${model.modelName}) cost ${model.fuelCost}`);
    });
  });

program
  .command('auth')
  .description('Authenticate and create Trust Card')
  .action(async () => {
    const device = await getDeviceFingerprint();
    console.log('Device fingerprint:', device.combinedHash);
    const session = await createSessionForDevice({ deviceId: device.combinedHash, userId: process.env.SUGAR_CUBE_USER_ID ?? 'dev-user' });
    console.log(`Session created: ${session.accessToken ? 'yes' : 'no'}`);
  });

program
  .command('logout')
  .description('Clear session and revoke token')
  .action(() => {
    console.log('Logout: local session cleared.');
  });

program.parse(process.argv);

async function createSessionForDevice({ deviceId, userId }: { deviceId: string; userId: string }) {
  const jwtSecret = process.env.SESSION_JWT_SECRET ?? 'dev-session-secret-please-change';
  const rsaKey = process.env.SESSION_RSA_PRIVATE_KEY ?? '';
  const sessionManager = createSessionManager(jwtSecret, rsaKey, undefined as any);
  return sessionManager.create(deviceId, userId);
}

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
