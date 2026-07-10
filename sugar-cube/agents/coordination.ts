import { registerShutdownHandlers } from '../operations/production-foundation.js';

export interface AgentPoolTask<T = unknown> {
  id: string;
  name: string;
  payload?: T;
}

export interface AgentPoolCoordinatorOptions<T = unknown> {
  maxConcurrent?: number;
  executor?: (task: AgentPoolTask<T>) => Promise<unknown>;
  shutdownGraceMs?: number;
}

export interface AgentPoolStatus {
  running: boolean;
  shutdownRequested: boolean;
  queued: number;
  active: number;
  completed: number;
  failed: number;
}

export class AgentPoolCoordinator<T = unknown> {
  private queue: AgentPoolTask<T>[] = [];
  private active = 0;
  private completed = 0;
  private failed = 0;
  private running = false;
  private shutdownRequested = false;
  private readonly workers = new Map<string, Promise<void>>();

  constructor(private readonly options: AgentPoolCoordinatorOptions<T> = {}) {}

  enqueue(task: AgentPoolTask<T>): string {
    this.queue.push(task);
    if (this.running) {
      void this.drain();
    }
    return task.id;
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.shutdownRequested = false;
    registerShutdownHandlers([() => this.stop()]);
    await this.drain();
  }

  async stop(): Promise<void> {
    this.shutdownRequested = true;
    this.running = false;
    await Promise.allSettled(Array.from(this.workers.values()));
  }

  getStatus(): AgentPoolStatus {
    return {
      running: this.running,
      shutdownRequested: this.shutdownRequested,
      queued: this.queue.length,
      active: this.active,
      completed: this.completed,
      failed: this.failed,
    };
  }

  private async drain(): Promise<void> {
    if (!this.running || this.shutdownRequested) return;

    const limit = this.options.maxConcurrent ?? 3;
    while (this.queue.length > 0 && this.active < limit) {
      const task = this.queue.shift();
      if (!task) break;
      this.active += 1;
      const workerId = `worker-${task.id}`;
      const worker = this.runTask(task)
        .catch(() => {
          this.failed += 1;
        })
        .finally(() => {
          this.active -= 1;
          this.workers.delete(workerId);
          if (this.running && !this.shutdownRequested) {
            void this.drain();
          }
        });
      this.workers.set(workerId, worker);
      this.completed += 1;
    }
  }

  private async runTask(task: AgentPoolTask<T>): Promise<void> {
    const executor = this.options.executor;
    if (executor) {
      await executor(task);
      return;
    }
    await Promise.resolve(task.payload);
  }
}

export function createAgentPoolCoordinator<T = unknown>(options?: AgentPoolCoordinatorOptions<T>): AgentPoolCoordinator<T> {
  return new AgentPoolCoordinator(options);
}
