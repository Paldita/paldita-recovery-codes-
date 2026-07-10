// filepath: sugar-cube/security/guards.ts
/**
 * Legacy security helpers from root/src/security.
 * Integrated into Sugar Cube security for execution guard,
 * file access control, and input sanitization.
 */

export interface ExecutionLimits {
  maxTimeout: number;
  maxMemory: number;
  maxCpu: number;
}

export class ExecutionGuard {
  private limits: ExecutionLimits;
  private activeProcesses: Map<string, { startTime: number; timeout: number }> = new Map();

  constructor(limits?: Partial<ExecutionLimits>) {
    this.limits = {
      maxTimeout: limits?.maxTimeout || 30000,
      maxMemory: limits?.maxMemory || 512 * 1024 * 1024,
      maxCpu: limits?.maxCpu || 80,
    };
  }

  startProcess(processId: string, timeout?: number): boolean {
    if (this.activeProcesses.size >= 10) {
      return false;
    }

    this.activeProcesses.set(processId, {
      startTime: Date.now(),
      timeout: timeout || this.limits.maxTimeout,
    });

    return true;
  }

  isValid(processId: string): boolean {
    const process = this.activeProcesses.get(processId);
    if (!process) {
      return false;
    }

    const elapsed = Date.now() - process.startTime;
    return elapsed < process.timeout;
  }

  endProcess(processId: string): void {
    this.activeProcesses.delete(processId);
  }

  getRemainingTime(processId: string): number {
    const process = this.activeProcesses.get(processId);
    if (!process) {
      return 0;
    }

    const elapsed = Date.now() - process.startTime;
    return Math.max(0, process.timeout - elapsed);
  }

  getLimits(): ExecutionLimits {
    return { ...this.limits };
  }

  setLimits(limits: Partial<ExecutionLimits>): void {
    this.limits = { ...this.limits, ...limits };
  }

  getActiveCount(): number {
    return this.activeProcesses.size;
  }
}

export interface FileAccessRules {
  allowedExtensions: string[];
  maxFileSize: number;
  allowedDirectories: string[];
}

export class FileAccessGuard {
  private rules: FileAccessRules;
  private readonly defaultRules: FileAccessRules = {
    allowedExtensions: ['.tscn', '.gd', '.godot', '.ts', '.js', '.json', '.md', '.txt'],
    maxFileSize: 10 * 1024 * 1024,
    allowedDirectories: [],
  };

  constructor(rules?: Partial<FileAccessRules>) {
    this.rules = { ...this.defaultRules, ...rules };
  }

  isExtensionAllowed(path: string): boolean {
    const ext = this.getExtension(path);
    return this.rules.allowedExtensions.includes(ext.toLowerCase());
  }

  isSizeAllowed(size: number): boolean {
    return size <= this.rules.maxFileSize;
  }

  isDirectoryAllowed(path: string): boolean {
    if (this.rules.allowedDirectories.length === 0) {
      return true;
    }

    const normalized = path.toLowerCase().replace(/\\/g, '/');
    for (const dir of this.rules.allowedDirectories) {
      const dirNormalized = dir.toLowerCase().replace(/\\/g, '/');
      if (normalized.startsWith(dirNormalized)) {
        return true;
      }
    }

    return false;
  }

  validateAccess(path: string, size?: number): { allowed: boolean; reason?: string } {
    if (!this.isExtensionAllowed(path)) {
      return { allowed: false, reason: 'Extension not allowed' };
    }

    if (size !== undefined && !this.isSizeAllowed(size)) {
      return { allowed: false, reason: 'File too large' };
    }

    if (!this.isDirectoryAllowed(path)) {
      return { allowed: false, reason: 'Directory not allowed' };
    }

    return { allowed: true };
  }

  private getExtension(path: string): string {
    const lastDot = path.lastIndexOf('.');
    if (lastDot === -1) return '';
    return path.slice(lastDot);
  }

  setRules(rules: Partial<FileAccessRules>): void {
    this.rules = { ...this.rules, ...rules };
  }

  getRules(): FileAccessRules {
    return { ...this.rules };
  }
}

const safePathChars = /^[a-zA-Z0-9._\-/\\]+$/;
const safeCmdChars = /^[a-zA-Z0-9._\-/\\: ]+$/;
const dangerousPatterns = [
  /;\s*rm\s+-rf/i,
  /;\s*del\s+\/s/i,
  /\|\s*sh/i,
  /\$\(.*\)/,
  /`.*`/,
  /&&.*rm/i,
  /\|\|.*rm/i,
  /\bcurl\b.*\|\s*sh/i,
  /wget.*\|\s*sh/i,
];

export class InputSanitizer {
  sanitizePath(path: string): string | null {
    if (!path || path.length === 0) {
      return null;
    }

    if (path.includes('\0')) {
      return null;
    }

    if (path.length > 4096) {
      return null;
    }

    if (!safePathChars.test(path)) {
      return null;
    }

    if (path.includes('..')) {
      return null;
    }

    return path;
  }

  sanitizeCommand(cmd: string): string | null {
    if (!cmd || cmd.length === 0) {
      return null;
    }

    for (const pattern of dangerousPatterns) {
      if (pattern.test(cmd)) {
        return null;
      }
    }

    if (!safeCmdChars.test(cmd)) {
      return null;
    }

    return cmd;
  }

  sanitizeString(input: string, maxLength = 1000): string | null {
    if (!input || input.length === 0) {
      return null;
    }

    const trimmed = input.trim();
    if (trimmed.length > maxLength) {
      return null;
    }

    if (trimmed.includes('\0')) {
      return null;
    }

    return trimmed;
  }

  validateProjectPath(path: string, allowedRoots: string[]): boolean {
    const sanitized = this.sanitizePath(path);
    if (!sanitized) return false;

    const normalized = sanitized.toLowerCase().replace(/\\/g, '/');

    for (const root of allowedRoots) {
      const rootNormalized = root.toLowerCase().replace(/\\/g, '/');
      if (normalized.startsWith(rootNormalized)) {
        return true;
      }
    }

    return false;
  }
}

export function createSecurityLayer() {
  return {
    sanitizer: new InputSanitizer(),
    executionGuard: new ExecutionGuard(),
    fileGuard: new FileAccessGuard(),
  };
}
