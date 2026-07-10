// filepath: src/tools/adapters/radare2.ts
import { spawn } from 'child_process';
import type { ToolAdapter, AdapterInput, AdapterOutput } from './index.js';

const DEFAULT_TIMEOUT = 30000; // 30 seconds

export class Radare2Adapter implements ToolAdapter {
  name = 'radare2';

  async execute(input: AdapterInput): Promise<AdapterOutput> {
    const startTime = Date.now();

    try {
      const command = input.command;
      const target = input.options?.target as string;

      if (!target && !command) {
        return {
          success: false,
          error: 'Missing required option: target or command',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      // Build r2 command
      const r2Args = this.buildCommand(command, target, input.options);
      
      const result = await this.runProcess('r2', r2Args, input.options?.timeout as number || DEFAULT_TIMEOUT);

      return {
        success: result.exitCode === 0,
        data: result.output,
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Radare2 execution failed',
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

  private buildCommand(
    command: string | undefined,
    target: string | undefined,
    options: Record<string, unknown> | undefined
  ): string[] {
    const args: string[] = [];

    if (target) {
      const sanitized = this.sanitizePath(target);
      if (sanitized) args.push(sanitized);
    }

    // Common analysis commands
    if (command === 'analyze') {
      args.push('-A', '-AA');
    } else if (command === 'info') {
      args.push('-I');
    } else if (command === 'strings') {
      args.push('-zz');
    } else if (command) {
      args.push('-c', command);
    }

    // Batch mode
    if (options?.batch) {
      args.push('-Q');
    }

    return args;
  }

  private sanitizePath(path: string): string | null {
    if (/^[a-zA-Z0-9._\-/]+$/.test(path)) {
      return path;
    }
    return null;
  }
}