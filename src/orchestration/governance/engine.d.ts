/**
 * Governance System
 *
 * Manages per-agent runtime permissions, access control,
 * resource limits, and policy enforcement.
 */
import type { AgentPermissions, GovernancePolicy } from "../types.js";
export declare class GovernanceEngine {
    private policies;
    private permissions;
    /**
     * Create a governance policy for a team
     */
    createPolicy(config: {
        name: string;
        description?: string;
        team_id: string;
        audit_enabled?: boolean;
        enforce_sandbox?: boolean;
        max_delegation_depth?: number;
        max_parallel_tasks?: number;
    }): GovernancePolicy;
    /**
     * Set permissions for an agent
     */
    setAgentPermissions(agentId: string, permissions: Partial<AgentPermissions>): AgentPermissions;
    /**
     * Check if an agent has permission for a specific operation
     */
    canExecute(agentId: string, operation: string, resource?: string): {
        allowed: boolean;
        reason?: string;
    };
    /**
     * Check if agent can spawn child agents
     */
    canSpawn(agentId: string): {
        allowed: boolean;
        limit?: number;
        reason?: string;
    };
    /**
     * Get memory allocation for agent
     */
    getMemoryAllocation(agentId: string): number;
    /**
     * Get fuel allocation for agent
     */
    getFuelAllocation(agentId: string): {
        per_task: number;
        per_hour: number;
    };
    /**
     * Get execution TTL for agent
     */
    getExecutionTTL(agentId: string): number;
    /**
     * Validate permissions for a team policy
     */
    validatePolicy(policyId: string): {
        valid: boolean;
        errors: string[];
    };
    /**
     * Apply a policy to a set of agents
     */
    applyPolicy(policyId: string, agentIds: string[]): {
        applied: number;
        errors: string[];
    };
    /**
     * Get agent permissions
     */
    getPermissions(agentId: string): AgentPermissions | null;
    /**
     * Get policy for a team
     */
    getPolicyForTeam(teamId: string): GovernancePolicy | null;
}
//# sourceMappingURL=engine.d.ts.map