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
import type { TeamTopology, Task, ExecutionContext, OrchestrationEvent } from "./types.js";
export declare class OrchestrationRuntime {
    readonly topology: TopologyManager;
    readonly governance: GovernanceEngine;
    readonly eventBus: EventBus;
    readonly fuel: FuelScheduler;
    readonly tracing: TraceCollector;
    private tasks;
    private activeExecutions;
    constructor();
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
    }): TeamTopology;
    /**
     * Create a task for execution
     */
    createTask(config: {
        team_id: string;
        request: string;
        plan: string;
        priority?: "low" | "normal" | "high" | "critical";
        fuel_required?: number;
        memory_required?: number;
        timeout_ms?: number;
    }): Promise<Task | null>;
    /**
     * Execute a task with full orchestration
     */
    executeTask(taskId: string, executor: (ctx: ExecutionContext) => Promise<string>): Promise<{
        success: boolean;
        result?: string;
        error?: string;
    }>;
    /**
     * Get task status
     */
    getTaskStatus(taskId: string): Task | null;
    /**
     * Get orchestration metrics
     */
    getMetrics(teamId: string): {
        fuel: {
            total_allocated: number;
            total_consumed: number;
            total_reserved: number;
            agent_count: number;
        };
        traces: import("./types.js").OrchestrationMetrics | null;
        events: {
            total_events: number;
            by_type: Record<string, number>;
        };
    };
    /**
     * Get execution report for a task
     */
    getExecutionReport(taskId: string): {
        task: Task | null;
        trace_report: {
            task_id: string;
            traces: import("./types.js").ExecutionTrace[];
            total_duration_ms: number;
            success_rate: number;
            depth: number;
            agent_count: number;
        };
        replay: {
            task_id: string;
            steps: string[];
            errors?: string[];
        };
    };
    /**
     * Validate team structure before execution
     */
    validateTeam(teamId: string): {
        valid: boolean;
        errors: string[];
    };
    /**
     * Get full runtime state snapshot
     */
    getState(): {
        teams: (teamId: string) => TeamTopology | undefined;
        active_tasks: number;
        active_executions: number;
        recent_events: OrchestrationEvent[];
    };
    private _timeout;
}
//# sourceMappingURL=runtime.d.ts.map