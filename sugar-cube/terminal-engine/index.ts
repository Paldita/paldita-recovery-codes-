/**
 * Terminal Engine Module
 * CLI configuration and styling
 */

import { exec as childExec } from 'node:child_process';
import { promisify } from 'node:util';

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

export async function run_in_terminal(command: string, options: { mode: string; timeout: number }): Promise<{ output: string }> {
  const shell = process.platform === 'win32' ? 'powershell.exe' : '/bin/bash';
  const timeout = typeof options.timeout === 'number' ? options.timeout : 30000;

  try {
    const { stdout, stderr } = await exec(command, {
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
  }
}
