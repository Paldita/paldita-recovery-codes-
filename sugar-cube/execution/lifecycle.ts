export type LifecycleState =
  | 'idle'
  | 'spawned'
  | 'assigned'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'archived';

export interface AgentLifecycleRecord {
  id: string;
  role: string;
  capabilities: string[];
  state: LifecycleState;
  currentTaskId?: string;
  createdAt: number;
  heartbeatAt: number;
  lastTransitionAt: number;
  completedTasks: number;
  failedTasks: number;
  costUsd: number;
  metadata: Record<string, unknown>;
}

export interface AgentLifecycleSnapshot {
  agents: AgentLifecycleRecord[];
  unhealthy: AgentLifecycleRecord[];
}

const VALID_TRANSITIONS: Record<LifecycleState, LifecycleState[]> = {
  idle: ['assigned', 'archived'],
  spawned: ['idle', 'assigned', 'archived'],
  assigned: ['running', 'failed', 'archived'],
  running: ['succeeded', 'failed', 'archived'],
  succeeded: ['idle', 'archived'],
  failed: ['idle', 'archived'],
  archived: [],
};

export class AgentLifecycleManager {
  private agents = new Map<string, AgentLifecycleRecord>();

  spawn(params: {
    id: string;
    role?: string;
    capabilities?: string[];
    metadata?: Record<string, unknown>;
  }): AgentLifecycleRecord {
    const now = Date.now();
    const record: AgentLifecycleRecord = {
      id: params.id,
      role: params.role ?? 'worker',
      capabilities: params.capabilities ?? [],
      state: 'spawned',
      createdAt: now,
      heartbeatAt: now,
      lastTransitionAt: now,
      completedTasks: 0,
      failedTasks: 0,
      costUsd: 0,
      metadata: params.metadata ?? {},
    };
    this.agents.set(record.id, record);
    return record;
  }

  get(agentId: string): AgentLifecycleRecord | undefined {
    return this.agents.get(agentId);
  }

  ensure(agentId: string, capabilities: string[] = []): AgentLifecycleRecord {
    return this.get(agentId) ?? this.spawn({ id: agentId, capabilities });
  }

  transition(agentId: string, nextState: LifecycleState): AgentLifecycleRecord {
    const record = this.ensure(agentId);
    if (!VALID_TRANSITIONS[record.state].includes(nextState)) {
      throw new Error(`Invalid agent state transition: ${record.state} -> ${nextState}`);
    }
    record.state = nextState;
    record.lastTransitionAt = Date.now();
    if (nextState === 'succeeded') {
      record.completedTasks += 1;
    } else if (nextState === 'failed') {
      record.failedTasks += 1;
    } else if (nextState === 'idle') {
      record.currentTaskId = undefined;
    }
    return record;
  }

  assign(agentId: string, taskId: string): AgentLifecycleRecord {
    const record = this.ensure(agentId);
    if (record.state === 'spawned') {
      this.transition(agentId, 'idle');
    }
    record.currentTaskId = taskId;
    return this.transition(agentId, 'assigned');
  }

  start(agentId: string): AgentLifecycleRecord {
    return this.transition(agentId, 'running');
  }

  finish(agentId: string, success: boolean, costUsd = 0): AgentLifecycleRecord {
    const record = this.transition(agentId, success ? 'succeeded' : 'failed');
    record.costUsd += costUsd;
    return record;
  }

  heartbeat(agentId: string): AgentLifecycleRecord {
    const record = this.ensure(agentId);
    record.heartbeatAt = Date.now();
    return record;
  }

  archive(agentId: string): AgentLifecycleRecord {
    return this.transition(agentId, 'archived');
  }

  list(): AgentLifecycleRecord[] {
    return Array.from(this.agents.values());
  }

  snapshot(staleAfterMs = 60_000): AgentLifecycleSnapshot {
    const now = Date.now();
    const agents = this.list();
    return {
      agents,
      unhealthy: agents.filter(
        (agent) => agent.state === 'running' && now - agent.heartbeatAt > staleAfterMs,
      ),
    };
  }
}
