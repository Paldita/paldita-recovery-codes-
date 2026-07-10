// filepath: src/tools/adapters/yara.ts
import { spawn } from 'child_process';
import type { ToolAdapter, AdapterInput, AdapterOutput } from './index.js';

const DEFAULT_TIMEOUT = 30000; // 30 seconds

export class YaraAdapter implements ToolAdapter {
  name = 'yara';

  async execute(input: AdapterInput): Promise<AdapterOutput> {
    const startTime = Date.now();

    try {
      const rule = input.rule;
      const target = input.options?.target as string;

      if (!rule && !target) {
        return {
          success: false,
          error: 'Missing required: rule or target',
          metadata: { duration: Date.now() - startTime, tool: this.name }
        };
      }

      // Build yara command
      const args = this.buildArgs(rule, target, input.options);
      
      const result = await this.runProcess('yara', args, input.options?.timeout as number || DEFAULT_TIMEOUT);

      return {
        success: result.exitCode === 0 || result.exitCode === 1, // 1 = no matches, 0 = matches found
        data: {
          matches: this.parseOutput((result.output as { stdout?: string }).stdout || ''),
          stderr: (result.output as { stderr?: string }).stderr || '',
          exitCode: result.exitCode
        },
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'YARA execution failed',
        metadata: { duration: Date.now() - startTime, tool: this.name }
      };
    }
  }

  private runProcess(cmd: string, args: string[], timeout: number): Promise<{ exitCode: number; output: { stdout: string; stderr: string } }> {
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

  private buildArgs(
    rule: string | undefined,
    target: string | undefined,
    options: Record<string, unknown> | undefined
  ): string[] {
    const args: string[] = [];

    // Rule source (file or inline)
    if (rule) {
      const sanitized = this.sanitizePath(rule);
      if (sanitized) args.push(sanitized);
    }

    // Target to scan
    if (target) {
      const sanitized = this.sanitizePath(target);
      if (sanitized) args.push(sanitized);
    }

    // Options
    if (options?.namespace) {
      args.push('--namespace', String(options.namespace));
    }
    if (options?.recursive) {
      args.push('-r');
    }
    if (options?.fast) {
      args.push('-f');
    }

    return args;
  }

  private parseOutput(output: string): string[] {
    // Parse YARA output into match array
    const matches: string[] = [];
    const lines = output.split('\n').filter(Boolean);
    
    for (const line of lines) {
      if (line.includes(':')) {
        const parts = line.split(':');
        if (parts.length >= 2) {
          matches.push(parts[1].trim());
        }
      }
    }
    
    return matches;
  }

  private sanitizePath(path: string): string | null {
    if (/^[a-zA-Z0-9._\-/]+$/.test(path)) {
      return path;
    }
    return null;
  }
}