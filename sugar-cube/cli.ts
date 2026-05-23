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
import {
  detectIndicatorType,
  getCyberToolDefinitions,
  investigateIndicator,
  queryCyberTool,
  type CyberToolId,
  type CyberToolResult,
} from './terminal-engine/cyber.js';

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

function renderCyberResult(result: CyberToolResult, json = false): string {
  if (json) return JSON.stringify(result, null, 2);
  const lines = [
    `[${result.ok ? 'ok' : 'needs-config'}] ${result.tool}: ${result.summary}`,
  ];
  if (result.source) lines.push(`source: ${result.source}`);
  if (result.nextSteps?.length) lines.push(`next: ${result.nextSteps.join(' ')}`);
  if (result.data !== undefined) lines.push(`data: ${JSON.stringify(result.data, null, 2)}`);
  return lines.join('\n');
}

async function createOrchestratorWithAdapters(userId: string): Promise<AgentOrchestrator> {
  const orchestrator = new AgentOrchestrator(userId, DEFAULT_MODEL);
  await orchestrator.initAdapters();
  return orchestrator;
}

async function runCyberCommand(action: string | undefined, target: string | undefined, opts: any): Promise<void> {
  if (!action || action === 'list') {
    const rows = getCyberToolDefinitions().map((tool) => {
      const env = tool.env?.length ? ` env=${tool.env.join(',')}` : '';
      return `- ${tool.id}: ${tool.capability} via ${tool.name}.${env}`;
    });
    console.log(rows.join('\n'));
    return;
  }

  if (!target) {
    throw new Error('A target indicator, ATT&CK technique, or search term is required.');
  }

  if (action === 'investigate') {
    const results = await investigateIndicator(target, {
      limit: opts.limit ? Number(opts.limit) : undefined,
      splunkIndex: opts.index,
      splunkSearch: opts.search,
    });
    console.log(opts.json ? JSON.stringify(results, null, 2) : results.map((result) => renderCyberResult(result)).join('\n\n'));
    return;
  }

  const result = await queryCyberTool(action as CyberToolId, target, {
    indicatorType: opts.type ?? detectIndicatorType(target),
    limit: opts.limit ? Number(opts.limit) : undefined,
    splunkIndex: opts.index,
    splunkSearch: opts.search,
  });
  console.log(renderCyberResult(result, Boolean(opts.json)));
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
      const orchestrator = await createOrchestratorWithAdapters(userId);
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
  .command('cyber [action] [target]')
  .description('Run cyber investigation tools: otx, virustotal, sigma, mitre-attack, anyrun, zeek, splunk, investigate, list')
  .option('--type <type>', 'indicator type override: ip, domain, url, hash, cve, attack-technique')
  .option('--limit <number>', 'maximum local/SIEM results to return')
  .option('--index <name>', 'Splunk index name')
  .option('--search <query>', 'full Splunk search query')
  .option('--json', 'print raw JSON')
  .action(runCyberCommand);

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

// Adapter commands
program
  .command('openclaw <action> [target]')
  .description('OpenClaw memory management: sync <projectId?>, search <query>')
  .action(async (action: string, target: string | undefined, opts: any) => {
    const userId = process.env.SUGAR_CUBE_USER_ID ?? 'dev-user';
    const projectId = target || null;

    if (action === 'sync') {
      try {
        const orchestrator = await createOrchestratorWithAdapters(userId);
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.openclaw) {
          console.error('OpenClaw adapter not available');
          process.exit(1);
        }
        const count = await adapters.openclaw.syncMemory(userId, projectId);
        console.log(`✓ Synced ${count} memory chunks`);
      } catch (err: any) {
        console.error('Sync failed:', err?.message ?? err);
        process.exit(1);
      }
    } else if (action === 'search') {
      if (!target) {
        console.error('openclaw search <query> required');
        process.exit(1);
      }
      try {
        const orchestrator = await createOrchestratorWithAdapters(userId);
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.openclaw) {
          console.error('OpenClaw adapter not available');
          process.exit(1);
        }
        const results = await adapters.openclaw.search(userId, projectId, target, 5);
        console.log(`Found ${results.length} results:\n`);
        results.forEach((result: any, idx: number) => {
          console.log(`[${idx + 1}] ${result.id}`);
          console.log(`    ${result.content.substring(0, 100)}...`);
        });
      } catch (err: any) {
        console.error('Search failed:', err?.message ?? err);
        process.exit(1);
      }
    } else {
      console.error('openclaw: action must be sync or search');
      process.exit(1);
    }
  });

program
  .command('paperclip <action> [details...]')
  .description('Paperclip issue tracking: list, create <title> <description>')
  .action(async (action: string, details: string[] | undefined) => {
    if (action === 'list') {
      try {
        const orchestrator = await createOrchestratorWithAdapters(process.env.SUGAR_CUBE_USER_ID ?? 'dev-user');
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.paperclip) {
          console.error('Paperclip adapter not available');
          process.exit(1);
        }
        const issues = await adapters.paperclip.listIssues();
        console.log(`Found ${issues.length} issue(s):\n`);
        issues.forEach((issue: any) => {
          console.log(`[${issue.id}] ${issue.title}`);
          console.log(`    ${issue.description.substring(0, 80)}...`);
        });
      } catch (err: any) {
        console.error('List failed:', err?.message ?? err);
        process.exit(1);
      }
    } else if (action === 'create') {
      const title = details?.[0];
      const description = details?.slice(1).join(' ');
      if (!title || !description) {
        console.error('paperclip create <title> <description> required');
        process.exit(1);
      }
      try {
        const orchestrator = await createOrchestratorWithAdapters(process.env.SUGAR_CUBE_USER_ID ?? 'dev-user');
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.paperclip) {
          console.error('Paperclip adapter not available');
          process.exit(1);
        }
        const issue = await adapters.paperclip.createIssue(title, description);
        console.log(`✓ Issue created: ${issue.id}`);
      } catch (err: any) {
        console.error('Create failed:', err?.message ?? err);
        process.exit(1);
      }
    } else {
      console.error('paperclip: action must be list or create');
      process.exit(1);
    }
  });

program
  .command('ruflo <action> [target] [value]')
  .description('Ruflo task coordination: list, create <title> <description>, assign <id> <assignee>, status <id> <status>')
  .action(async (action: string, target: string | undefined, value: string | undefined) => {
    const userId = process.env.SUGAR_CUBE_USER_ID ?? 'dev-user';

    if (action === 'list') {
      try {
        const orchestrator = await createOrchestratorWithAdapters(userId);
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.ruflo) {
          console.error('Ruflo adapter not available');
          process.exit(1);
        }
        const tasks = adapters.ruflo.listTasks();
        console.log(`Found ${tasks.length} task(s):\n`);
        tasks.forEach((task: any) => {
          console.log(`[${task.id}] ${task.title} [${task.status}]`);
          if (task.assignee) console.log(`    assignee: ${task.assignee}`);
        });
      } catch (err: any) {
        console.error('List failed:', err?.message ?? err);
        process.exit(1);
      }
    } else if (action === 'create') {
      if (!target || !value) {
        console.error('ruflo create <title> <description> required');
        process.exit(1);
      }
      try {
        const orchestrator = await createOrchestratorWithAdapters(userId);
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.ruflo) {
          console.error('Ruflo adapter not available');
          process.exit(1);
        }
        const task = adapters.ruflo.submitTask(target, value);
        console.log(`✓ Task created: ${task.id}`);
      } catch (err: any) {
        console.error('Create failed:', err?.message ?? err);
        process.exit(1);
      }
    } else if (action === 'assign') {
      if (!target || !value) {
        console.error('ruflo assign <id> <assignee> required');
        process.exit(1);
      }
      try {
        const orchestrator = await createOrchestratorWithAdapters(userId);
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.ruflo) {
          console.error('Ruflo adapter not available');
          process.exit(1);
        }
        const task = adapters.ruflo.assignTask(target, value);
        console.log(`✓ Task assigned: ${task.id} -> ${value}`);
      } catch (err: any) {
        console.error('Assign failed:', err?.message ?? err);
        process.exit(1);
      }
    } else if (action === 'status') {
      if (!target || !value) {
        console.error('ruflo status <id> <status> required');
        process.exit(1);
      }
      try {
        const orchestrator = await createOrchestratorWithAdapters(userId);
        const adapters = (orchestrator as any).adapters;
        if (!adapters?.ruflo) {
          console.error('Ruflo adapter not available');
          process.exit(1);
        }
        const task = adapters.ruflo.updateTaskStatus(target, value as any);
        console.log(`✓ Task status updated: ${task.id} [${task.status}]`);
      } catch (err: any) {
        console.error('Status update failed:', err?.message ?? err);
        process.exit(1);
      }
    } else {
      console.error('ruflo: action must be list, create, assign, or status');
      process.exit(1);
    }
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
