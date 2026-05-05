// filepath: src/tools/adapters/ghidra.ts
import { spawn } from 'child_process';
import type { ToolAdapter, AdapterInput, AdapterOutput } from './index.js';

const DEFAULT_TIMEOUT = 60000; // 1 minute
const GHIDRA_HEADLESS = process.env.GHIDRA_HEADLESS_BIN || 'support/headlessGhidra.jar';

export class GhidraAdapter implements ToolAdapter {
  name = 'ghidra';

  async execute(input: AdapterInput): Promise<AdapterOutput> {
    const startTime = Date.now();

    try {
      const projectName = input.options?.project as string || 'default';
      const analysisTarget = input.options?.target as string;
      
      if (!analysisTarget) {
        return {
          success: false,
          error: 'Missing required option: target (binary path)',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      // Sanitize input - only allow safe characters
      const sanitizedTarget = this.sanitizePath(analysisTarget);
      if (!sanitizedTarget) {
        return {
          success: false,
          error: 'Invalid target path: contains unsafe characters',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      // Execute Ghidra in headless mode using spawn
      const result = await this.runProcess(
        'java',
        ['-jar', GHIDRA_HEADLESS, projectName, analysisTarget, '-overwrite'],
        input.options?.timeout as number || DEFAULT_TIMEOUT
      );

      return {
        success: result.exitCode === 0,
        data: result.output,
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Ghidra execution failed',
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    }
  }

  private runProcess(cmd: string, args: string[], timeout: number): Promise<{ exitCode: number; output: unknown }> {
    return new Promise((resolve) => {
      const proc = spawn(cmd, args, { shell: true });
      let stdout = '';
      let stderr = '';
      
      const timer = setTimeout(() => {
        proc.kill();
        resolve({ exitCode: -1, output: { stdout: '', stderr: 'Timeout' } });
      }, timeout);

      proc.stdout.on('data', (data) => { stdout += data.toString(); });
      proc.stderr.on('data', (data) => { stderr += data.toString(); });
      
      proc.on('close', (code) => {
        clearTimeout(timer);
        resolve({ exitCode: code ?? -1, output: { stdout, stderr } });
      });
      
      proc.on('error', () => {
        clearTimeout(timer);
        resolve({ exitCode: -1, output: { stdout, stderr } });
      });
    });
  }

  private sanitizePath(path: string): string | null {
    // Only allow alphanumeric, dash, underscore, dot, forward slash
    if (/^[a-zA-Z0-9._\-/]+$/.test(path)) {
      return path;
    }
    return null;
  }
}