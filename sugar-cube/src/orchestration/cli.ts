/**
 * Orchestration CLI Commands
 * 
 * Commands for creating teams, managing agents, executing tasks,
 * and viewing orchestration metrics/traces.
 */

import { OrchestrationRuntime } from "./runtime.js";
import type { ExecutionContext } from "./types.js";

export interface CLIContext {
  runtime: OrchestrationRuntime;
  output: (msg: string) => void;
}

export class OrchestrationCLI {
  private runtime: OrchestrationRuntime;
  private out: (msg: string) => void;

  constructor(runtime: OrchestrationRuntime, output = console.log) {
    this.runtime = runtime;
    this.out = output;
  }

  /**
   * Create a new team
   * Usage: team create --name <name> --leader <agent-id> [--depth <n>] [--fuel <amount>]
   */
  async createTeam(args: {
    name: string;
    leader: string;
    depth?: number;
    concurrent?: number;
    fuel?: number;
    description?: string;
  }): Promise<void> {
    try {
      const team = this.runtime.initializeTeam({
        name: args.name,
        leader_id: args.leader,
        description: args.description,
        max_depth: args.depth ?? 5,
        max_concurrent: args.concurrent ?? 10,
        fuel_pool: args.fuel ?? 10000
      });

      this.out(`✓ Team created: ${team.id}`);
      this.out(`  Name: ${team.name}`);
      this.out(`  Leader: ${team.leader_id}`);
      this.out(`  Fuel Pool: ${team.fuel_pool}`);
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }

  /**
   * Add an agent to a team
   * Usage: team add --team <team-id> --agent <agent-id> --role <role> [--parent <parent-id>]
   */
  async addAgentToTeam(args: {
    team: string;
    agent: string;
    role: "subleader" | "executor" | "validator";
    parent?: string;
  }): Promise<void> {
    try {
      let result;

      if (args.role === "subleader") {
        result = this.runtime.topology.addSubleader(args.team, args.agent, {
          max_children: 3
        });
      } else {
        result = this.runtime.topology.addExecutor(args.team, args.agent, args.parent);
      }

      if (!result) {
        this.out(`✗ Failed to add agent`);
        return;
      }

      this.out(`✓ Agent added: ${args.agent}`);
      this.out(`  Role: ${result.role}`);
      this.out(`  Team: ${result.teamId}`);
      this.out(`  Fuel Budget: ${result.fuel_budget}`);
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }

  /**
   * Display team topology
   * Usage: team graph --team <team-id>
   */
  async showTeamGraph(args: { team: string }): Promise<void> {
    try {
      const graph = this.runtime.topology.getTeamGraph(args.team);

      this.out(`\n📊 Team Topology: ${args.team}`);
      this.out(JSON.stringify(graph, null, 2));
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }

  /**
   * Validate team structure
   * Usage: team validate --team <team-id>
   */
  async validateTeam(args: { team: string }): Promise<void> {
    try {
      const result = this.runtime.validateTeam(args.team);

      if (result.valid) {
        this.out(`✓ Team structure is valid`);
      } else {
        this.out(`✗ Team structure has errors:`);
        for (const error of result.errors) {
          this.out(`  - ${error}`);
        }
      }
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }

  /**
   * Create an execution task
   * Usage: task create --team <team-id> --request <request> --plan <plan> [--fuel <amount>]
   */
  async createTask(args: {
    team: string;
    request: string;
    plan: string;
    fuel?: number;
    priority?: string;
    timeout?: number;
  }): Promise<string | null> {
    try {
      const task = await this.runtime.createTask({
        team_id: args.team,
        request: args.request,
        plan: args.plan,
        fuel_required: args.fuel ?? 100,
        priority: (args.priority as any) ?? "normal",
        timeout_ms: args.timeout ?? 300000
      });

      if (!task) {
        this.out(`✗ Failed to create task`);
        return null;
      }

      this.out(`✓ Task created: ${task.id}`);
      this.out(`  Status: ${task.status}`);
      this.out(`  Priority: ${task.priority}`);
      this.out(`  Fuel Required: ${task.fuel_required}`);

      return task.id;
    } catch (error) {
      this.out(`✗ Error: ${error}`);
      return null;
    }
  }

  /**
   * Execute a task
   * Usage: task execute --id <task-id>
   */
  async executeTask(args: { id: string }): Promise<void> {
    try {
      const task = this.runtime.getTaskStatus(args.id);
      if (!task) {
        this.out(`✗ Task not found: ${args.id}`);
        return;
      }

      this.out(`⏳ Executing task: ${args.id}`);

      // Mock executor for demo
      const result = await this.runtime.executeTask(args.id, async (ctx: ExecutionContext) => {
        // Simulate execution
        await new Promise<void>((resolve) => setTimeout(resolve, 500));
        return `Executed: ${ctx.task_id}`;
      });

      if (result.success) {
        this.out(`✓ Task completed`);
        this.out(`  Result: ${result.result}`);
      } else {
        this.out(`✗ Task failed: ${result.error}`);
      }
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }

  /**
   * Show task status
   * Usage: task status --id <task-id>
   */
  async taskStatus(args: { id: string }): Promise<void> {
    try {
      const task = this.runtime.getTaskStatus(args.id);
      if (!task) {
        this.out(`✗ Task not found: ${args.id}`);
        return;
      }

      this.out(`\n📋 Task Status: ${args.id}`);
      this.out(`  Status: ${task.status}`);
      this.out(`  Priority: ${task.priority}`);
      this.out(`  Assigned To: ${task.assigned_to}`);
      this.out(`  Fuel Required: ${task.fuel_required}`);
      if (task.result) {
        this.out(`  Result: ${task.result}`);
      }
      if (task.error) {
        this.out(`  Error: ${task.error}`);
      }
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }

  /**
   * Show orchestration metrics
   * Usage: metrics --team <team-id>
   */
  async showMetrics(args: { team: string }): Promise<void> {
    try {
      const metrics = this.runtime.getMetrics(args.team);

      this.out(`\n📊 Orchestration Metrics: ${args.team}`);
      this.out(`Fuel:`);
      this.out(`  Total Allocated: ${metrics.fuel.total_allocated}`);
      this.out(`  Total Consumed: ${metrics.fuel.total_consumed}`);
      this.out(`  Total Reserved: ${metrics.fuel.total_reserved}`);
      this.out(`Traces:`);
      this.out(`  Total Tasks: ${metrics.traces?.total_tasks ?? 0}`);
      this.out(`  Completed: ${metrics.traces?.completed_tasks ?? 0}`);
      this.out(`  Failed: ${metrics.traces?.failed_tasks ?? 0}`);
      this.out(`Events:`);
      this.out(
        `  Total Events: ${metrics.events.total_events}`
      );
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }

  /**
   * Show execution trace/replay
   * Usage: trace replay --task <task-id>
   */
  async replayTrace(args: { task: string }): Promise<void> {
    try {
      const replay = this.runtime.tracing.replay(args.task);

      this.out(`\n🔄 Execution Replay: ${args.task}`);
      for (const step of replay.steps) {
        this.out(`  ${step}`);
      }
      if (replay.errors) {
        this.out(`\nErrors:`);
        for (const error of replay.errors) {
          this.out(`  ✗ ${error}`);
        }
      }
    } catch (error) {
      this.out(`✗ Error: ${error}`);
    }
  }
}
