/**
 * Execution Tracing & Observability
 *
 * Records detailed execution traces for every orchestration decision,
 * enabling replay, debugging, and auditability.
 * All agent activity is traceable.
 */
import type { ExecutionTrace, OrchestrationMetrics } from "../types.js";
export declare class TraceCollector {
    private traces;
    private metrics;
    private readonly maxTraces;
    /**
     * Record an execution trace
     */
    record(taskId: string, teamId: string, agentId: string, operation: string, duration_ms: number, input?: unknown, output?: unknown, depth?: number, status?: "success" | "error" | "timeout"): ExecutionTrace;
    /**
     * Link a child trace to parent
     */
    linkTrace(childTraceIdx: number, parentTraceIdx: number): void;
    /**
     * Get trace tree for a task (with all children)
     */
    getTraceTree(taskId: string): ExecutionTrace[];
    /**
     * Get traces for an agent
     */
    getAgentTraces(agentId: string, limit?: number): ExecutionTrace[];
    /**
     * Get traces for a team
     */
    getTeamTraces(teamId: string, limit?: number): ExecutionTrace[];
    /**
     * Get traces by status
     */
    getTracesByStatus(status: "success" | "error" | "timeout", limit?: number): ExecutionTrace[];
    /**
     * Get execution metrics for a team
     */
    getMetrics(teamId: string): OrchestrationMetrics | null;
    /**
     * Get all team metrics
     */
    getAllMetrics(): Map<string, OrchestrationMetrics>;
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
    };
    /**
     * Replay execution trace
     */
    replay(taskId: string): {
        task_id: string;
        steps: string[];
        errors?: string[];
    };
    /**
     * Get performance analysis
     */
    getPerformanceAnalysis(teamId: string): {
        avg_task_duration: number;
        p95_duration: number;
        p99_duration: number;
        error_rate: number;
        total_traces: number;
    };
    /**
     * Prune old traces
     */
    pruneTraces(olderThanHours?: number): number;
    /**
     * Export traces as JSON for external analysis
     */
    exportTraces(teamId?: string, format?: "json" | "csv"): string;
    private _updateMetrics;
}
//# sourceMappingURL=collector.d.ts.map