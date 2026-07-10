/**
 * Terminal Engine Module
 * CLI configuration and styling
 */

import { exec as childExec } from 'node:child_process';
import { promisify } from 'node:util';
import { InputSanitizer, ExecutionGuard, FileAccessGuard } from '../security/guards.js';

export {
  SUGAR_CUBE_THEME,
  CLI_COMMANDS,
  SPINNERS,
  formatResponse,
  formatDiff,
  type TerminalTheme,
  type TerminalLayout,
} from './config.js';

export {
  CYBER_TOOLS,
  detectIndicatorType,
  getCyberToolDefinitions,
  investigateIndicator,
  parseZeekLog,
  queryCyberTool,
  type CyberQueryOptions,
  type CyberToolDefinition,
  type CyberToolId,
  type CyberToolResult,
  type IndicatorType,
} from './cyber.js';

const exec = promisify(childExec);

// Global guard instances
const sanitizer = new InputSanitizer();
const executionGuard = new ExecutionGuard({
  maxTimeout: 30000,
  maxMemory: 512 * 1024 * 1024,
  maxCpu: 80,
});
const fileGuard = new FileAccessGuard({
  allowedExtensions: ['.tscn', '.gd', '.godot', '.ts', '.js', '.json', '.md', '.txt'],
  maxFileSize: 10 * 1024 * 1024,
  allowedDirectories: [],
});

export async function run_in_terminal(command: string, options: { mode: string; timeout: number }): Promise<{ output: string }> {
  // GUARD 1: Sanitize command input
  const sanitized = sanitizer.sanitizeCommand(command);
  if (!sanitized) {
    throw new Error('Command failed input sanitization: potentially malicious syntax detected');
  }

  // GUARD 2: Check execution limits
  const processId = `proc_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  const timeout = typeof options.timeout === 'number' ? options.timeout : 30000;

  if (!executionGuard.startProcess(processId, timeout)) {
    throw new Error('Execution guard: too many active processes (max 10)');
  }

  const shell = process.platform === 'win32' ? 'powershell.exe' : '/bin/bash';

  try {
    const { stdout, stderr } = await exec(sanitized, {
      shell,
      timeout,
      windowsHide: true,
      maxBuffer: 20 * 1024 * 1024,
    });

    const output = [String(stdout || '').trim(), String(stderr || '').trim()].filter(Boolean).join('\n');
    return { output: output || '' };
  } catch (err: any) {
    const output = String(err.stdout ?? '') || String(err.stderr ?? '') || String(err.message ?? '');
    return { output: output.trim() };
  } finally {
    executionGuard.endProcess(processId);
  }
}
