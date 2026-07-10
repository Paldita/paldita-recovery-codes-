/**
 * Orchestration Runtime
 * 
 * Central coordinator that ties together topology, governance,
 * events, fuel, memory, and tracing into a cohesive runtime.
 */

import { TopologyManager } from "./topology/manager.js";
import { GovernanceEngine } from "./governance/engine.js";
import { EventBus } from "./coordination/event_bus.js";
import { FuelScheduler } from "./scheduler/fuel.js";
import { TraceCollector } from "./tracing/collector.js";
import type {
  TeamTopology,
  AgentNode,
  Task,
  ExecutionContext,
  OrchestrationEvent
} from "./types.js";

export class OrchestrationRuntime {
  readonly topology: TopologyManager;
  readonly governance: GovernanceEngine;
  readonly eventBus: EventBus;
  readonly fuel: FuelScheduler;
  readonly tracing: TraceCollector;

  private tasks: Map<string, Task> = new Map();
  private activeExecutions: Map<string, ExecutionContext> = new Map();

  constructor() {
    this.topology = new TopologyManager();
    this.governance = new GovernanceEngine();
    this.eventBus = new EventBus();
    this.fuel = new FuelScheduler();
    this.tracing = new TraceCollector();
  }

  /**
   * Initialize runtime with a team
   */
  initializeTeam(config: {
    name: string;
    description?: string;
    leader_id: string;
    max_depth?: number;
    max_concurrent?: number;
    fuel_pool?: number;
  }): TeamTopology {
    const team = this.topology.createTeam(config);

    // Create governance policy
    this.governance.createPolicy({
      name: `Policy-${team.id}`,
      team_id: team.id,
      enforce_sandbox: true,
      audit_enabled: true
    });

    // Allocate fuel to leader
    this.fuel.allocateFuel(config.leader_id, team.id, config.fuel_pool ?? 10000);

    this.eventBus.emit(
      "agent.spawned",
      config.leader_id,
      team.id,
      { team_name: team.name },
      "info"
    );

    return team;
  }

  /**
   * Create a task for execution
   */
  async createTask(config: {
    team_id: string;
    request: string;
    plan: string;
    priority?: "low" | "normal" | "high" | "critical";
    fuel_required?: number;
    memory_required?: number;
    timeout_ms?: number;
  }): Promise<Task | null> {
    const team = this.topology.getTeam(config.team_id);
    if (!team) return null;

    // Assign to leader
    const leader = this.topology.getAgent(team.leader_id);
    if (!leader) return null;

    // Check if leader has permission to execute
    const canExecute = this.governance.canExecute(leader.id, "execute_task");
    if (!canExecute.allowed) {
      this.eventBus.emit(
        "task.failed",
        leader.id,
        team.id,
        { reason: canExecute.reason },
        "warning"
      );
      return null;
    }

    // Check fuel
    const fuelRequired = config.fuel_required ?? 100;
    if (!this.fuel.hasSufficientFuel(leader.id, fuelRequired)) {
      this.eventBus.emit(
        "fuel.depleted",
        leader.id,
        team.id,
        { required: fuelRequired },
        "warning"
      );
      return null;
    }

    // Reserve fuel
    const task: Task = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      team_id: config.team_id,
      assigned_to: leader.id,
      request: config.request,
      plan: config.plan,
      status: "pending",
      priority: config.priority ?? "normal",
      fuel_required: fuelRequired,
      memory_required: config.memory_required ?? 256,
      timeout_ms: config.timeout_ms ?? 300000,
      created_at: Date.now()
    };

    this.tasks.set(task.id, task);

    // Reserve fuel
    this.fuel.reserve(leader.id, team.id, task.id, fuelRequired);

    this.eventBus.emit("task.created", leader.id, team.id, { task_id: task.id }, "info");

    return task;
  }

  /**
   * Execute a task with full orchestration
   */
  async executeTask(
    taskId: string,
    executor: (ctx: ExecutionContext) => Promise<string>
  ): Promise<{ success: boolean; result?: string; error?: string }> {
    const task = this.tasks.get(taskId);
    if (!task) return { success: false, error: "Task not found" };

    const agent = this.topology.getAgent(task.assigned_to!);
    if (!agent) return { success: false, error: "Agent not found" };

    // Check execution permission
    const canExecute = this.governance.canExecute(agent.id, "execute_task");
    if (!canExecute.allowed) {
      return { success: false, error: canExecute.reason };
    }

    const team = this.topology.getTeam(task.team_id);
    if (!team) return { success: false, error: "Team not found" };

    try {
      task.status = "running";
      task.started_at = Date.now();

      const startTime = Date.now();

      const ctx: ExecutionContext = {
        task_id: taskId,
        team_id: task.team_id,
        agent_id: agent.id,
        request_id: `req-${Date.now()}`,
        timestamp: Date.now(),
        depth: 0,
        memory_context: {},
        fuel_allocated: task.fuel_required
      };

      this.activeExecutions.set(taskId, ctx);
      this.eventBus.emit("task.started", agent.id, team.id, { task_id: taskId }, "info");

      // Execute with timeout
      const result = await Promise.race([
        executor(ctx),
        this._timeout(task.timeout_ms)
      ]);

      const duration = Date.now() - startTime;

      // Consume fuel
      this.fuel.consume(agent.id, team.id, taskId, task.fuel_required);

      // Record trace
      this.tracing.record(
        taskId,
        team.id,
        agent.id,
        "execute_task",
        duration,
        task.request,
        result,
        0,
        "success"
      );

      task.status = "completed";
      task.completed_at = Date.now();
      task.result = result;

      this.eventBus.emit(
        "task.completed",
        agent.id,
        team.id,
        { task_id: taskId, duration },
        "info"
      );

      this.activeExecutions.delete(taskId);

      return { success: true, result };
    } catch (error) {
      const duration = Date.now() - (task.started_at || Date.now());
      const errorMsg = error instanceof Error ? error.message : String(error);

      // Refund fuel on failure
      this.fuel.refund(agent.id, task.team_id, taskId, task.fuel_required);

      // Record error trace
      this.tracing.record(
        taskId,
        task.team_id,
        agent.id,
        "execute_task",
        duration,
        task.request,
        errorMsg,
        0,
        "error"
      );

      task.status = "failed";
      task.completed_at = Date.now();
      task.error = errorMsg;

      this.eventBus.emit(
        "task.failed",
        agent.id,
        task.team_id,
        { task_id: taskId, error: errorMsg },
        "error"
      );

      this.activeExecutions.delete(taskId);

      return { success: false, error: errorMsg };
    }
  }

  /**
   * Get task status
   */
  getTaskStatus(taskId: string): Task | null {
    return this.tasks.get(taskId) ?? null;
  }

  /**
   * Get orchestration metrics
   */
  getMetrics(teamId: string) {
    return {
      fuel: this.fuel.getTeamStats(teamId),
      traces: this.tracing.getMetrics(teamId),
      events: this.eventBus.getTeamSummary(teamId)
    };
  }

  /**
   * Get execution report for a task
   */
  getExecutionReport(taskId: string) {
    return {
      task: this.getTaskStatus(taskId),
      trace_report: this.tracing.generateReport(taskId),
      replay: this.tracing.replay(taskId)
    };
  }

  /**
   * Validate team structure before execution
   */
  validateTeam(teamId: string): { valid: boolean; errors: string[] } {
    return this.topology.validateTeamStructure(teamId);
  }

  /**
   * Get full runtime state snapshot
   */
  getState() {
    return {
      teams: this.topology.getTeams(),
      agents: this.topology.getAgents(),
      active_tasks: this.tasks.size,
      active_executions: this.activeExecutions.size,
      recent_events: this.eventBus.getEvents(undefined, undefined, 50)
    };
  }

  // ============= PRIVATE HELPERS =============

  private _timeout(ms: number): Promise<never> {
    return new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Execution timeout after ${ms}ms`)), ms)
    );
  }
}
