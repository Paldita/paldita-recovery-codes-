export type RoutedTaskPriority = 'low' | 'normal' | 'high' | 'critical';

export interface RoutableTask {
  id: string;
  title?: string;
  description: string;
  type?: string;
  priority?: RoutedTaskPriority;
  dependencies?: string[];
  targetFile?: string;
}

export interface RoutableAgent {
  id: string;
  capabilities?: string[];
  activeTaskCount?: number;
  successRate?: number;
  state?: string;
}

export interface TaskAssignment {
  taskId: string;
  agentId: string;
  assignedAt: number;
  reason: string;
}

const PRIORITY_WEIGHT: Record<RoutedTaskPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

function normalizeTaskType(task: RoutableTask): string {
  const text = `${task.type ?? ''} ${task.title ?? ''} ${task.description}`.toLowerCase();
  if (/test|spec|coverage/.test(text)) return 'test';
  if (/review|audit|security/.test(text)) return 'review';
  if (/doc|readme|comment/.test(text)) return 'docs';
  if (/bug|fix|debug|error/.test(text)) return 'debug';
  if (/deploy|release|ship/.test(text)) return 'deploy';
  if (/design|ui|ux|frontend/.test(text)) return 'design';
  return 'code';
}

export class TaskRouter {
  resolveExecutionOrder(tasks: RoutableTask[]): RoutableTask[] {
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const resolved: RoutableTask[] = [];
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const visit = (task: RoutableTask) => {
      if (visited.has(task.id)) return;
      if (visiting.has(task.id)) {
        throw new Error(`Circular task dependency detected at ${task.id}`);
      }
      visiting.add(task.id);
      for (const dependency of task.dependencies ?? []) {
        const depTask = byId.get(dependency);
        if (depTask) visit(depTask);
      }
      visiting.delete(task.id);
      visited.add(task.id);
      resolved.push(task);
    };

    const sorted = [...tasks].sort(
      (a, b) => PRIORITY_WEIGHT[b.priority ?? 'normal'] - PRIORITY_WEIGHT[a.priority ?? 'normal'],
    );
    for (const task of sorted) visit(task);
    return resolved;
  }

  selectAgent(task: RoutableTask, agents: RoutableAgent[]): RoutableAgent {
    if (agents.length === 0) {
      throw new Error('No agents available for routing');
    }

    const taskType = normalizeTaskType(task);
    const candidates = agents
      .filter((agent) => agent.state === undefined || ['idle', 'spawned', 'active'].includes(agent.state))
      .map((agent) => {
        const capabilities = new Set((agent.capabilities ?? []).map((item) => item.toLowerCase()));
        const capabilityMatch = capabilities.has(taskType) || capabilities.has('code') || capabilities.size === 0;
        const successScore = agent.successRate ?? 1;
        const loadPenalty = agent.activeTaskCount ?? 0;
        const score = (capabilityMatch ? 10 : 0) + successScore * 5 - loadPenalty * 2;
        return { agent, score, capabilityMatch };
      })
      .sort((a, b) => b.score - a.score);

    const selected = candidates[0]?.agent ?? agents[0];
    if (!selected) throw new Error('No routable agent selected');
    return selected;
  }

  route(tasks: RoutableTask[], agents: RoutableAgent[]): TaskAssignment[] {
    const activeLoads = new Map(agents.map((agent) => [agent.id, agent.activeTaskCount ?? 0]));
    const ordered = this.resolveExecutionOrder(tasks);
    const assignments: TaskAssignment[] = [];

    for (const task of ordered) {
      const selected = this.selectAgent(
        task,
        agents.map((agent) => ({ ...agent, activeTaskCount: activeLoads.get(agent.id) ?? 0 })),
      );
      activeLoads.set(selected.id, (activeLoads.get(selected.id) ?? 0) + 1);
      assignments.push({
        taskId: task.id,
        agentId: selected.id,
        assignedAt: Date.now(),
        reason: `matched ${normalizeTaskType(task)} with load ${activeLoads.get(selected.id)}`,
      });
    }

    return assignments;
  }
}
