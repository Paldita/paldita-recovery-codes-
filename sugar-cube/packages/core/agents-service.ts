import { AgentOrchestrator, WorkerAgent } from './agent/orchestrator.js';
import { ACP, ACPSigner } from './acp.js';

export interface AgentsServiceOptions {
  orchestrator?: AgentOrchestrator;
  acp?: ACP;
  signer?: ACPSigner;
  timeoutMs?: number;
}

export class AgentsService {
  private orchestrator: AgentOrchestrator;
  private acp?: ACP;
  private timeoutMs: number;

  constructor(opts?: AgentsServiceOptions) {
    this.orchestrator = opts?.orchestrator ?? new AgentOrchestrator();
    this.acp = opts?.acp;
    this.timeoutMs = opts?.timeoutMs ?? 5 * 60 * 1000;
  }

  /** High-level flow: spawn agents, publish tasks over ACP, wait for results, aggregate */
  async spawnAndRun(task: string, desiredCount?: number) {
    const agents = this.orchestrator.spawnAgents(task, desiredCount);
    if (!this.acp) throw new Error('ACP not provided - cannot dispatch to agents');

    const pending = new Map<string, { resolve: (v: any) => void; reject: (e: any) => void }>();

    // Subscribe to results channel
    await this.acp.subscribe('sugar-cube:agents:result', async (payload: any, meta: any) => {
      try {
        const agentId = payload.agentId;
        const entry = pending.get(agentId);
        if (entry) {
          entry.resolve(payload);
          pending.delete(agentId);
        }
      } catch (err) {
        // swallow
      }
    });

    // Publish tasks
    for (const agent of agents) {
      const promise = new Promise((resolve, reject) => {
        pending.set(agent.agentId, { resolve, reject });
      });
      // publish with ACP
      await this.acp.publish('sugar-cube:agents:work', { agentId: agent.agentId, task: agent.taskDescription });
      // set up timeout for each agent
      const to = setTimeout(() => {
        const entry = pending.get(agent.agentId);
        if (entry) {
          entry.reject(new Error('agent timeout'));
          pending.delete(agent.agentId);
        }
      }, this.timeoutMs);
      // when the promise settles, clear timeout
      promise.finally(() => clearTimeout(to));
    }

    // wait for all to settle
    const waits = Array.from(pending.entries()).map(([agentId, p]) => {
      return new Promise(resolve => {
        // transform to resolved structure
        p.resolve = (v: any) => resolve({ agentId, success: true, result: v });
        p.reject = (e: any) => resolve({ agentId, success: false, error: e && e.message });
      });
    });

    const settled = await Promise.all(waits);
    const aggregated = this.orchestrator.aggregateResults(settled.map((s: any) => ({ agentId: s.agentId, success: !!s.success, result: s.result, error: s.error })));
    return { perAgent: settled, aggregated };
  }
}
