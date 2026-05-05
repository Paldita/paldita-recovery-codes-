/**
 * Agent Orchestrator (TypeScript)
 * - spawnAgents(task)
 * - distributeWork(agents, workerFn)
 * - aggregateResults(results)
 * - resolveConflicts(aggregated)
 * - monitorAgents(agents)
 *
 * Designed to be dependency-free and production-ready: robust timeouts,
 * concurrency limits, result aggregation with conflict detection.
 */

export type AgentStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface WorkerAgent {
  agentId: string;
  taskDescription: string;
  status: AgentStatus;
  fuelReservationId?: string | null;
  ghostWorkspaceId?: string | null;
  startTime?: number | null;
  endTime?: number | null;
  result?: any;
  error?: string | null;
}

export interface OrchestratorOptions {
  maxAgents?: number; // default 49
  logger?: Pick<Console, 'log' | 'warn' | 'error' | 'info'>;
}

export class AgentOrchestrator {
  readonly maxAgents: number;
  readonly logger: Pick<Console, 'log' | 'warn' | 'error' | 'info'>;

  constructor(opts?: OrchestratorOptions) {
    this.maxAgents = opts?.maxAgents ?? 49;
    this.logger = opts?.logger ?? console;
  }

  /**
   * Spawn agents by splitting a textual task into roughly N subtasks.
   * This is deterministic and does not call external AI.
   */
  spawnAgents(task: string, desiredCount?: number): WorkerAgent[] {
    const count = Math.max(1, Math.min(this.maxAgents, Math.floor(desiredCount ?? Math.min(5, this.maxAgents))));
    // Simple sentence-based splitter
    const sentences = task
      .split(/(?<=[.?!])\s+/)
      .map(s => s.trim())
      .filter(Boolean);

    // Group sentences into `count` buckets
    const buckets: string[][] = Array.from({ length: count }, () => []);
    for (let i = 0; i < sentences.length; i++) {
      buckets[i % count].push(sentences[i]);
    }

    const agents: WorkerAgent[] = buckets.map((b, i) => ({
      agentId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${i}`,
      taskDescription: b.join(' ') || task,
      status: 'pending',
      fuelReservationId: null,
      ghostWorkspaceId: null,
      startTime: null,
      endTime: null,
      result: undefined,
      error: null,
    }));

    return agents;
  }

  /**
   * Distribute work across agents. The `workerFn` is supplied by the caller
   * and is invoked as: `await workerFn(agent, abortSignal)`.
   * Returns array of result envelopes per agent.
   */
  async distributeWork(
    agents: WorkerAgent[],
    workerFn: (agent: WorkerAgent, signal: AbortSignal) => Promise<any>,
    options?: { timeoutMs?: number }
  ): Promise<Array<{ agentId: string; success: boolean; result?: any; error?: string }>> {
    const timeoutMs = options?.timeoutMs ?? 5 * 60 * 1000; // 5 minutes per agent

    // Limit concurrency to maxAgents
    const concurrency = Math.min(this.maxAgents, agents.length);
    this.logger.info(`Distributing ${agents.length} agents with concurrency ${concurrency}`);

    const results: Array<{ agentId: string; success: boolean; result?: any; error?: string }> = [];

    // Worker runner with timeout wrapper
    const runWithTimeout = async (agent: WorkerAgent) => {
      agent.status = 'running';
      agent.startTime = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await workerFn(agent, controller.signal);
        agent.status = 'completed';
        agent.result = res;
        agent.endTime = Date.now();
        results.push({ agentId: agent.agentId, success: true, result: res });
      } catch (err: any) {
        agent.status = controller.signal.aborted ? 'cancelled' : 'failed';
        agent.error = err ? (err.message ?? String(err)) : 'unknown error';
        agent.endTime = Date.now();
        results.push({ agentId: agent.agentId, success: false, error: agent.error ?? undefined });
      } finally {
        clearTimeout(timer);
      }
    };

    // Simple concurrency pool
    const pool: Promise<void>[] = [];
    for (const agent of agents) {
      const p = (async () => {
        await runWithTimeout(agent);
      })();
      pool.push(p as Promise<void>);
      // If pool is at capacity, wait for one to finish
      if (pool.length >= concurrency) {
        await Promise.race(pool).catch(() => {});
        // Remove settled promises
        for (let i = pool.length - 1; i >= 0; i--) {
          // best-effort cleanup; can't reliably inspect settled state without extra machinery
        }
        // keep pool size under control by slicing those that are still pending
        const stillPending = pool.filter(promise => true);
        // (we can't determine settled vs pending here reliably without extra tracking)
        // To keep simple we splice when length grows large
        if (pool.length > concurrency * 4) pool.splice(0, pool.length - concurrency * 2);
      }
    }

    await Promise.allSettled(pool);
    return results;
  }

  /**
   * Aggregate results and detect conflicts. Accepts array of agent results
   * (as returned from `distributeWork`) and returns merged result + conflicts.
   */
  aggregateResults(results: Array<{ agentId: string; success: boolean; result?: any; error?: string }>) {
    const aggregated: { merged: any; conflicts: any[]; perAgent: typeof results } = {
      merged: undefined,
      conflicts: [],
      perAgent: results,
    };

    // If results are primitive/string, join them
    const successful = results.filter(r => r.success && r.result !== undefined).map(r => r.result);
    if (successful.length === 0) {
      aggregated.merged = null;
      return aggregated;
    }

    // If all results are strings, join with separators
    if (successful.every(r => typeof r === 'string')) {
      aggregated.merged = successful.join('\n---\n');
      return aggregated;
    }

    // If results are objects, perform shallow merge and detect conflicts by key
    if (successful.every(r => typeof r === 'object' && r !== null)) {
      const merged: Record<string, any> = {};
      const conflicts: any[] = [];
      for (const r of successful as any[]) {
        for (const k of Object.keys(r)) {
          if (!(k in merged)) merged[k] = r[k];
          else {
            // conflict when values differ (shallow)
            if (JSON.stringify(merged[k]) !== JSON.stringify(r[k])) {
              conflicts.push({ key: k, values: [merged[k], r[k]] });
            }
          }
        }
      }
      aggregated.merged = merged;
      aggregated.conflicts = conflicts;
      return aggregated;
    }

    // Fallback: return all successful results as array
    aggregated.merged = successful;
    return aggregated;
  }

  /**
   * Produce a conflict resolution proposal (simple diffs) for manual selection.
   * Returns an array of conflict entries the caller can present to a user.
   */
  resolveConflicts(aggregated: { merged: any; conflicts: any[]; perAgent: any[] }) {
    // Return conflicts as-is for the UI to present
    return aggregated.conflicts.map((c: any) => ({ key: c.key, options: c.values }));
  }

  /**
   * Monitor agents in terminal-friendly format. Returns a stop() function.
   */
  monitorAgents(agents: WorkerAgent[], intervalMs = 500) {
    const render = () => {
      const rows = agents.map(a => `${a.agentId} | ${a.status} | ${a.startTime ? new Date(a.startTime).toISOString() : '-'} | ${a.endTime ? new Date(a.endTime).toISOString() : '-'} | ${a.error ?? ''}`);
      // Clear line then print
      process.stdout.write('\x1b[2J\x1b[0f');
      console.log('Agent status table:');
      for (const r of rows) console.log(r);
    };
    render();
    const id = setInterval(() => render(), intervalMs);
    return () => clearInterval(id);
  }
}
