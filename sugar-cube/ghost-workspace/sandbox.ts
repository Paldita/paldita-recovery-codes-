/**
 * Ghost Workspace: Sandboxed Execution Environment
 * 
 * Isolated filesystem for AI proposals:
 * 1. User proposes change -> Ghost Workspace created
 * 2. Change applied to isolated copy
 * 3. Tests/lint/type checks run (up to 3 loops if failing)
 * 4. If passes: show diff to user for approval
 * 5. User approves -> apply to real files
 * 6. Auto-saves verified state as SugarGit branch
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

export interface GhostWorkspaceConfig {
  projectPath: string;
  tempDir: string;
  maxLoops: number; // default 3
  timeoutMs: number; // default 30000
}

export interface GhostWorkspaceResult {
  success: boolean;
  diff: string;
  logs: {
    test?: string;
    lint?: string;
    typeCheck?: string;
    errors?: string[];
  };
  approval: boolean; // user approved
  appliedToReal: boolean; // changes applied to real files
}

export class GhostWorkspace {
  private workspaceId: string;
  private sandboxPath: string;
  private loopCount: number = 0;

  constructor(private config: GhostWorkspaceConfig) {
    this.workspaceId = `ghost-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    this.sandboxPath = path.join(config.tempDir, this.workspaceId);
  }

  /**
   * Create isolated copy of project
   */
  async initialize(): Promise<void> {
    if (fs.existsSync(this.sandboxPath)) {
      fs.rmSync(this.sandboxPath, { recursive: true });
    }
    fs.mkdirSync(this.sandboxPath, { recursive: true });

    // Copy project files (exclude node_modules, .git, etc.)
    this.copyFiles(this.config.projectPath, this.sandboxPath, [
      'node_modules',
      '.git',
      'dist',
      'build',
      '.next',
    ]);
  }

  /**
   * Apply proposed change to sandbox copy
   */
  async applyChange(filePath: string, newContent: string): Promise<void> {
    const sandboxFilePath = path.join(this.sandboxPath, path.relative(this.config.projectPath, filePath));
    fs.mkdirSync(path.dirname(sandboxFilePath), { recursive: true });
    fs.writeFileSync(sandboxFilePath, newContent, 'utf-8');
  }

  /**
   * Run tests, lint, type checks with retry loop
   */
  async verifyChanges(): Promise<{ passed: boolean; logs: Record<string, string> }> {
    const logs: Record<string, string> = {};

    for (this.loopCount = 0; this.loopCount < this.config.maxLoops; this.loopCount++) {
      try {
        // Run tests
        if (fs.existsSync(path.join(this.sandboxPath, 'package.json'))) {
          try {
            logs.test = execSync('npm test', {
              cwd: this.sandboxPath,
              timeout: this.config.timeoutMs,
              encoding: 'utf-8',
            });
          } catch (err) {
            logs.test = String(err);
          }

          // Run linter
          try {
            logs.lint = execSync('npm run lint', {
              cwd: this.sandboxPath,
              timeout: this.config.timeoutMs,
              encoding: 'utf-8',
            });
          } catch (err) {
            logs.lint = String(err);
          }

          // Type check
          try {
            logs.typeCheck = execSync('npm run type-check', {
              cwd: this.sandboxPath,
              timeout: this.config.timeoutMs,
              encoding: 'utf-8',
            });
          } catch (err) {
            logs.typeCheck = String(err);
          }
        }

        // If all checks passed, break loop
        if (!logs.test?.includes('error') && !logs.lint?.includes('error') && !logs.typeCheck?.includes('error')) {
          return { passed: true, logs };
        }
      } catch (err) {
        logs.errors = (logs.errors ?? '') + '\n' + String(err);
      }
    }

    return { passed: false, logs };
  }

  /**
   * Show diff between sandbox and real files
   */
  async getDiff(): Promise<string> {
    try {
      // Prefer `git diff --no-index` for cross-platform compatibility when git is available
      try {
        return execSync(
          `git --no-pager diff --no-index --no-prefix -- "${this.config.projectPath}" "${this.sandboxPath}"`,
          { encoding: 'utf-8', stdio: 'pipe' }
        );
      } catch (gitErr) {
        // Fall back to system `diff` when available
        try {
          return execSync(`diff -r "${this.config.projectPath}" "${this.sandboxPath}"`, {
            encoding: 'utf-8',
            stdio: 'pipe',
          });
        } catch (diffErr) {
          // Final fallback: produce a simple directory-level diff using Node.js
          return this.computeDirDiff();
        }
      }
    } catch (err) {
      return String(err);
    }
  }

  private computeDirDiff(): string {
    const changes: string[] = [];
    const walk = (dir: string, base: string = ''): string[] => {
      if (!fs.existsSync(dir)) return [];
      const out: string[] = [];
      for (const e of fs.readdirSync(dir)) {
        const p = path.join(dir, e);
        const rel = path.join(base, e);
        if (fs.statSync(p).isDirectory()) {
          out.push(...walk(p, rel));
        } else {
          out.push(rel);
        }
      }
      return out;
    };

    const baseFiles = new Set(walk(this.config.projectPath));
    const sandboxFiles = new Set(walk(this.sandboxPath));

    for (const f of Array.from(sandboxFiles)) {
      if (!baseFiles.has(f)) {
        changes.push(`ADDED: ${f}`);
      }
    }
    for (const f of Array.from(baseFiles)) {
      if (!sandboxFiles.has(f)) {
        changes.push(`REMOVED: ${f}`);
      }
    }

    for (const f of Array.from(baseFiles)) {
      if (sandboxFiles.has(f)) {
        const a = path.join(this.config.projectPath, f);
        const b = path.join(this.sandboxPath, f);
        try {
          const ca = fs.readFileSync(a, 'utf-8');
          const cb = fs.readFileSync(b, 'utf-8');
          if (ca !== cb) {
            changes.push(`MODIFIED: ${f}`);
            // include a lightweight context (first 10 lines of diff)
            const aLines = ca.split(/\r?\n/).slice(0, 10);
            const bLines = cb.split(/\r?\n/).slice(0, 10);
            changes.push('--- original (first 10 lines) ---');
            changes.push(...aLines);
            changes.push('--- sandbox (first 10 lines) ---');
            changes.push(...bLines);
          }
        } catch (err) {
          changes.push(`MODIFIED: ${f} (could not read contents)`);
        }
      }
    }

    return changes.join('\n') || 'No differences detected';
  }

  /**
   * Apply verified changes to real files
   */
  async applyToRealFiles(): Promise<void> {
    this.copyFiles(this.sandboxPath, this.config.projectPath, []);
  }

  /**
   * Clean up sandbox
   */
  async cleanup(): Promise<void> {
    if (fs.existsSync(this.sandboxPath)) {
      fs.rmSync(this.sandboxPath, { recursive: true });
    }
  }

  private copyFiles(source: string, dest: string, excludeDirs: string[]): void {
    if (!fs.existsSync(source)) return;

    const entries = fs.readdirSync(source);
    for (const entry of entries) {
      if (excludeDirs.includes(entry)) continue;

      const sourcePath = path.join(source, entry);
      const destPath = path.join(dest, entry);

      if (fs.statSync(sourcePath).isDirectory()) {
        fs.mkdirSync(destPath, { recursive: true });
        this.copyFiles(sourcePath, destPath, excludeDirs);
      } else {
        fs.cpSync(sourcePath, destPath);
      }
    }
  }
}
