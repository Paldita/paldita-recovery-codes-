/**
 * Fuel Scheduler
 *
 * Manages fuel (computational resource credits) allocation, budgeting,
 * and consumption tracking across agents and teams.
 * Integrates with existing fuel system in Sugar Cube.
 */
export interface FuelAllocation {
    agent_id: string;
    team_id: string;
    budget: number;
    consumed: number;
    reserved: number;
    timestamp: number;
}
export interface FuelTransaction {
    id: string;
    agent_id: string;
    team_id: string;
    task_id: string;
    amount: number;
    type: "consume" | "refund" | "reserve" | "release";
    reason: string;
    timestamp: number;
}
export declare class FuelScheduler {
    private allocations;
    private transactions;
    private readonly maxTransactions;
    /**
     * Initialize fuel allocation for an agent
     */
    allocateFuel(agentId: string, teamId: string, budget: number): FuelAllocation;
    /**
     * Reserve fuel for a pending task
     */
    reserve(agentId: string, teamId: string, taskId: string, amount: number): {
        success: boolean;
        reason?: string;
    };
    /**
     * Consume reserved fuel (on task execution)
     */
    consume(agentId: string, teamId: string, taskId: string, amount: number): {
        success: boolean;
        reason?: string;
    };
    /**
     * Refund fuel (if task failed or was cancelled)
     */
    refund(agentId: string, teamId: string, taskId: string, amount: number): {
        success: boolean;
        reason?: string;
    };
    /**
     * Release reserved fuel (if reservation was cancelled)
     */
    release(agentId: string, teamId: string, taskId: string, amount: number): {
        success: boolean;
        reason?: string;
    };
    /**
     * Check if agent has sufficient fuel
     */
    hasSufficientFuel(agentId: string, amount: number): boolean;
    /**
     * Get fuel status for an agent
     */
    getStatus(agentId: string): FuelAllocation | null;
    /**
     * Get fuel statistics for a team
     */
    getTeamStats(teamId: string): {
        total_allocated: number;
        total_consumed: number;
        total_reserved: number;
        agent_count: number;
    };
    /**
     * Get transaction history
     */
    getTransactions(agentId?: string, teamId?: string, limit?: number): FuelTransaction[];
    /**
     * Prune old transactions (for cleanup)
     */
    pruneTransactions(olderThanHours?: number): number;
    private _recordTransaction;
}
//# sourceMappingURL=fuel.d.ts.map