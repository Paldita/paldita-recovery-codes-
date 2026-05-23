/**
 * Execution Tracing & Observability
 * 
 * Records detailed execution traces for every orchestration decision,
 * enabling replay, debugging, and auditability.
 * All agent activity is traceable.
 */

import { randomUUID } from "crypto";
import type { ExecutionTrace, OrchestrationMetrics } from "../types.js";

export class TraceCollector {
  private traces: ExecutionTrace[] = [];
  private metrics: Map<string, OrchestrationMetrics> = new Map();
  private readonly maxTraces = 50000;

  /**
   * Record an execution trace
   */
  record(
    taskId: string,
    teamId: string,
    agentId: string,
    operation: string,
    duration_ms: number,
    input?: unknown,
    output?: unknown,
    depth: number = 0,
    status: "success" | "error" | "timeout" = "success"
  ): ExecutionTrace {
    const trace: ExecutionTrace = {
      task_id: taskId,
      team_id: teamId,
      agent_id: agentId,
      operation,
      input,
      output,
      duration_ms,
      timestamp: Date.now(),
      depth,
      status
    };

    this.traces.push(trace);

    // Prune old traces if cache is full
    if (this.traces.length > this.maxTraces) {
      this.traces = this.traces.slice(-this.maxTraces);
    }

    // Update metrics
    this._updateMetrics(teamId, status, duration_ms);

    return trace;
  }

  /**
   * Link a child trace to parent
   */
  linkTrace(childTraceIdx: number, parentTraceIdx: number): void {
    if (childTraceIdx < this.traces.length && parentTraceIdx < this.traces.length) {
      this.traces[childTraceIdx].parent_trace = this.traces[parentTraceIdx].task_id;
    }
  }

  /**
   * Get trace tree for a task (with all children)
   */
  getTraceTree(taskId: string): ExecutionTrace[] {
    const tree: ExecutionTrace[] = [];
    const visited = new Set<string>();

    const collect = (id: string): void => {
      if (visited.has(id)) return;
      visited.add(id);

      const trace = this.traces.find((t) => t.task_id === id);
      if (trace) {
        tree.push(trace);

        // Find children
        const children = this.traces.filter((t) => t.parent_trace === id);
        for (const child of children) {
          collect(child.task_id);
        }
      }
    };

    collect(taskId);
    return tree;
  }

  /**
   * Get traces for an agent
   */
  getAgentTraces(agentId: string, limit: number = 100): ExecutionTrace[] {
    return this.traces
      .filter((t) => t.agent_id === agentId)
      .slice(-limit);
  }

  /**
   * Get traces for a team
   */
  getTeamTraces(teamId: string, limit: number = 100): ExecutionTrace[] {
    return this.traces
      .filter((t) => t.team_id === teamId)
      .slice(-limit);
  }

  /**
   * Get traces by status
   */
  getTracesByStatus(
    status: "success" | "error" | "timeout",
    limit: number = 100
  ): ExecutionTrace[] {
    return this.traces
      .filter((t) => t.status === status)
      .slice(-limit);
  }

  /**
   * Get execution metrics for a team
   */
  getMetrics(teamId: string): OrchestrationMetrics | null {
    return this.metrics.get(teamId) ?? null;
  }

  /**
   * Get all team metrics
   */
  getAllMetrics(): Map<string, OrchestrationMetrics> {
    return new Map(this.metrics);
  }

  /**
   * Generate execution report for a task
   */
  generateReport(taskId: string): {
    task_id: string;
    traces: ExecutionTrace[];
    total_duration_ms: number;
    success_rate: number;
    depth: number;
    agent_count: number;
  } {
    const traces = this.getTraceTree(taskId);

    if (traces.length === 0) {
      return {
        task_id: taskId,
        traces: [],
        total_duration_ms: 0,
        success_rate: 0,
        depth: 0,
        agent_count: 0
      };
    }

    const successCount = traces.filter((t) => t.status === "success").length;
    const maxDepth = Math.max(...traces.map((t) => t.depth));
    const agents = new Set(traces.map((t) => t.agent_id));

    return {
      task_id: taskId,
      traces,
      total_duration_ms: traces.reduce((sum, t) => sum + t.duration_ms, 0),
      success_rate: traces.length > 0 ? successCount / traces.length : 0,
      depth: maxDepth,
      agent_count: agents.size
    };
  }

  /**
   * Replay execution trace
   */
  replay(taskId: string): {
    task_id: string;
    steps: string[];
    errors?: string[];
  } {
    const traces = this.getTraceTree(taskId);

    const steps = traces.map(
      (t) =>
        `[${t.status.toUpperCase()}] ${t.agent_id}:${t.operation} (${t.duration_ms}ms)`
    );

    const errors = traces
      .filter((t) => t.status === "error")
      .map((t) => `${t.agent_id}:${t.operation} - ${t.output}`);

    return {
      task_id: taskId,
      steps,
      errors: errors.length > 0 ? errors : undefined
    };
  }

  /**
   * Get performance analysis
   */
  getPerformanceAnalysis(
    teamId: string
  ): {
    avg_task_duration: number;
    p95_duration: number;
    p99_duration: number;
    error_rate: number;
    total_traces: number;
  } {
    const teamTraces = this.traces.filter((t) => t.team_id === teamId);

    if (teamTraces.length === 0) {
      return {
        avg_task_duration: 0,
        p95_duration: 0,
        p99_duration: 0,
        error_rate: 0,
        total_traces: 0
      };
    }

    const durations = teamTraces.map((t) => t.duration_ms).sort((a, b) => a - b);
    const errorCount = teamTraces.filter((t) => t.status === "error").length;

    return {
      avg_task_duration:
        durations.reduce((sum, d) => sum + d, 0) / durations.length,
      p95_duration: durations[Math.floor(durations.length * 0.95)],
      p99_duration: durations[Math.floor(durations.length * 0.99)],
      error_rate: errorCount / teamTraces.length,
      total_traces: teamTraces.length
    };
  }

  /**
   * Prune old traces
   */
  pruneTraces(olderThanHours: number = 24): number {
    const cutoff = Date.now() - olderThanHours * 3600000;
    const before = this.traces.length;
    this.traces = this.traces.filter((t) => t.timestamp > cutoff);
    return before - this.traces.length;
  }

  /**
   * Export traces as JSON for external analysis
   */
  exportTraces(teamId?: string, format: "json" | "csv" = "json"): string {
    const data = teamId
      ? this.traces.filter((t) => t.team_id === teamId)
      : this.traces;

    if (format === "json") {
      return JSON.stringify(data, null, 2);
    }

    // CSV format
    const rows = [
      "task_id,team_id,agent_id,operation,duration_ms,status,timestamp"
    ];
    for (const trace of data) {
      rows.push(
        `${trace.task_id},${trace.team_id},${trace.agent_id},${trace.operation},${trace.duration_ms},${trace.status},${trace.timestamp}`
      );
    }
    return rows.join("\n");
  }

  // ============= PRIVATE HELPERS =============

  private _updateMetrics(
    teamId: string,
    status: string,
    duration_ms: number
  ): void {
    let metrics = this.metrics.get(teamId);

    if (!metrics) {
      metrics = {
        team_id: teamId,
        total_tasks: 0,
        completed_tasks: 0,
        failed_tasks: 0,
        avg_task_duration_ms: 0,
        total_fuel_consumed: 0,
        peak_concurrent_tasks: 0,
        timestamp: Date.now()
      };
    }

    metrics.total_tasks++;
    if (status === "success") {
      metrics.completed_tasks++;
    } else if (status === "error") {
      metrics.failed_tasks++;
    }

    metrics.avg_task_duration_ms =
      (metrics.avg_task_duration_ms * (metrics.total_tasks - 1) +
        duration_ms) /
      metrics.total_tasks;

    metrics.timestamp = Date.now();

    this.metrics.set(teamId, metrics);
  }
}
