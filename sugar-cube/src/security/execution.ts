// filepath: src/security/execution.ts
/**
 * ExecutionGuard - Enforce timeouts and execution limits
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
      maxMemory: limits?.maxMemory || 512 * 1024 * 1024, // 512MB
      maxCpu: limits?.maxCpu || 80 // 80%
    };
  }

  /**
   * Start tracking a process
   */
  startProcess(processId: string, timeout?: number): boolean {
    // Check if too many processes
    if (this.activeProcesses.size >= 10) {
      return false;
    }

    this.activeProcesses.set(processId, {
      startTime: Date.now(),
      timeout: timeout || this.limits.maxTimeout
    });

    return true;
  }

  /**
   * Check if process is within timeout
   */
  isValid(processId: string): boolean {
    const process = this.activeProcesses.get(processId);
    if (!process) return false;

    const elapsed = Date.now() - process.startTime;
    return elapsed < process.timeout;
  }

  /**
   * End tracking a process
   */
  endProcess(processId: string): void {
    this.activeProcesses.delete(processId);
  }

  /**
   * Get remaining time for a process
   */
  getRemainingTime(processId: string): number {
    const process = this.activeProcesses.get(processId);
    if (!process) return 0;

    const elapsed = Date.now() - process.startTime;
    return Math.max(0, process.timeout - elapsed);
  }

  /**
   * Get current limits
   */
  getLimits(): ExecutionLimits {
    return { ...this.limits };
  }

  /**
   * Update limits
   */
  setLimits(limits: Partial<ExecutionLimits>): void {
    this.limits = { ...this.limits, ...limits };
  }

  /**
   * Get active process count
   */
  getActiveCount(): number {
    return this.activeProcesses.size;
  }
}

/**
 * GuardedProcess - Process with execution guards
 */
export class GuardedProcess {
  private guard: ExecutionGuard;
  private processId: string;
  private valid: boolean = true;

  constructor(guard: ExecutionGuard, processId: string, timeout?: number) {
    this.guard = guard;
    this.processId = processId;
    this.valid = guard.startProcess(processId, timeout);
  }

  /**
   * Check if still valid
   */
  check(): boolean {
    if (!this.valid) return false;
    this.valid = this.guard.isValid(this.processId);
    return this.valid;
  }

  /**
   * Get remaining time
   */
  getRemainingTime(): number {
    return this.guard.getRemainingTime(this.processId);
  }

  /**
   * Cleanup
   */
  dispose(): void {
    this.guard.endProcess(this.processId);
  }
}