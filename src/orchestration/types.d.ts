/**
 * Core orchestration types
 *
 * Defines the interfaces and types for dynamic multi-agent orchestration,
 * topology management, governance, and coordination.
 */
export interface AgentNode {
    id: string;
    name: string;
    role: "leader" | "subleader" | "executor" | "validator" | "specialist";
    teamId: string;
    parentId?: string;
    fuel_budget: number;
    memory_limit: number;
    spawn_authority: boolean;
    max_children?: number;
    capabilities?: string[];
    domain?: string;
    created_at: number;
    status: "active" | "idle" | "busy" | "suspended";
}
export interface TeamTopology {
    id: string;
    name: string;
    description?: string;
    leader_id: string;
    subleaders: string[];
    members: AgentNode[];
    max_depth: number;
    max_concurrent: number;
    fuel_pool: number;
    created_at: number;
    updated_at: number;
}
export interface DelegationMap {
    source_agent: string;
    target_team: string;
    task_scope: string[];
    approval_required: boolean;
    max_spawn_count: number;
}
export interface Task {
    id: string;
    team_id: string;
    assigned_to?: string;
    request: string;
    plan: string;
    status: "pending" | "running" | "completed" | "failed" | "cancelled";
    priority: "low" | "normal" | "high" | "critical";
    fuel_required: number;
    memory_required: number;
    timeout_ms: number;
    created_at: number;
    started_at?: number;
    completed_at?: number;
    result?: string;
    error?: string;
    parent_task?: string;
    spawned_tasks?: string[];
}
export interface ExecutionContext {
    task_id: string;
    team_id: string;
    agent_id: string;
    request_id: string;
    timestamp: number;
    depth: number;
    memory_context: Record<string, unknown>;
    fuel_allocated: number;
}
export interface AgentPermissions {
    agent_id: string;
    filesystem_scope?: {
        allowed_paths: string[];
        readonly: boolean;
    };
    memory_scope?: {
        team_shared: boolean;
        leader_only: boolean;
        personal_limit: number;
    };
    spawn_authority?: {
        enabled: boolean;
        max_per_hour: number;
    };
    tool_permissions?: {
        allowed: string[];
        blocked: string[];
    };
    network_access?: {
        enabled: boolean;
        allowed_domains?: string[];
    };
    fuel_allocation?: {
        per_task: number;
        per_hour: number;
    };
    execution_ttl_ms?: number;
}
export interface GovernancePolicy {
    id: string;
    name: string;
    description?: string;
    team_id: string;
    permissions: AgentPermissions[];
    audit_enabled: boolean;
    enforce_sandbox: boolean;
    max_delegation_depth: number;
    max_parallel_tasks: number;
    created_at: number;
}
export type OrchestrationEventType = "task.created" | "task.started" | "task.completed" | "task.failed" | "agent.spawned" | "agent.terminated" | "delegation.requested" | "delegation.approved" | "delegation.rejected" | "fuel.consumed" | "fuel.depleted" | "memory.alert" | "error.cascading";
export interface OrchestrationEvent {
    id: string;
    type: OrchestrationEventType;
    source_agent: string;
    team_id: string;
    timestamp: number;
    data: Record<string, unknown>;
    severity: "info" | "warning" | "error" | "critical";
}
export interface CoordinationMessage {
    id: string;
    from_agent: string;
    to_agent?: string;
    broadcast_team?: string;
    type: "task_assignment" | "status_update" | "failure_notification" | "escalation";
    payload: unknown;
    timestamp: number;
    ttl_ms?: number;
}
export interface ExecutionTrace {
    task_id: string;
    team_id: string;
    agent_id: string;
    operation: string;
    input?: unknown;
    output?: unknown;
    duration_ms: number;
    timestamp: number;
    depth: number;
    parent_trace?: string;
    status: "success" | "error" | "timeout";
}
export interface OrchestrationMetrics {
    team_id: string;
    total_tasks: number;
    completed_tasks: number;
    failed_tasks: number;
    avg_task_duration_ms: number;
    total_fuel_consumed: number;
    peak_concurrent_tasks: number;
    timestamp: number;
}
export interface FailureRecoveryPlan {
    task_id: string;
    agent_id: string;
    error: string;
    recovery_strategy: "retry" | "escalate" | "fallback" | "abort";
    retry_count: number;
    max_retries: number;
    backoff_ms: number;
}
export interface CircularDependencyDetection {
    detected: boolean;
    chain: string[];
    timestamp: number;
}
export interface OrchestrationRuntime {
    active_teams: Map<string, TeamTopology>;
    active_tasks: Map<string, Task>;
    active_agents: Map<string, AgentNode>;
    event_bus: OrchestrationEvent[];
    traces: ExecutionTrace[];
    metrics: OrchestrationMetrics;
}
//# sourceMappingURL=types.d.ts.map