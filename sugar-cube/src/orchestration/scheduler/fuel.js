/**
 * Fuel Scheduler
 *
 * Manages fuel (computational resource credits) allocation, budgeting,
 * and consumption tracking across agents and teams.
 * Integrates with existing fuel system in Sugar Cube.
 */
import { randomUUID } from "crypto";
export class FuelScheduler {
    allocations = new Map();
    transactions = [];
    maxTransactions = 100000;
    /**
     * Initialize fuel allocation for an agent
     */
    allocateFuel(agentId, teamId, budget) {
        const allocation = {
            agent_id: agentId,
            team_id: teamId,
            budget,
            consumed: 0,
            reserved: 0,
            timestamp: Date.now()
        };
        this.allocations.set(agentId, allocation);
        return allocation;
    }
    /**
     * Reserve fuel for a pending task
     */
    reserve(agentId, teamId, taskId, amount) {
        const alloc = this.allocations.get(agentId);
        if (!alloc) {
            return {
                success: false,
                reason: `No allocation for agent ${agentId}`
            };
        }
        const available = alloc.budget - alloc.consumed - alloc.reserved;
        if (amount > available) {
            return {
                success: false,
                reason: `Insufficient fuel: need ${amount}, have ${available}`
            };
        }
        alloc.reserved += amount;
        this._recordTransaction(agentId, teamId, taskId, amount, "reserve", `Reserved for task ${taskId}`);
        return { success: true };
    }
    /**
     * Consume reserved fuel (on task execution)
     */
    consume(agentId, teamId, taskId, amount) {
        const alloc = this.allocations.get(agentId);
        if (!alloc) {
            return {
                success: false,
                reason: `No allocation for agent ${agentId}`
            };
        }
        if (amount > alloc.reserved) {
            return {
                success: false,
                reason: `Fuel not reserved: attempted to consume ${amount}, reserved ${alloc.reserved}`
            };
        }
        alloc.reserved -= amount;
        alloc.consumed += amount;
        this._recordTransaction(agentId, teamId, taskId, amount, "consume", `Consumed for task ${taskId}`);
        // Check if depleted
        if (alloc.consumed >= alloc.budget) {
            console.warn(`Agent ${agentId} fuel depleted`);
        }
        return { success: true };
    }
    /**
     * Refund fuel (if task failed or was cancelled)
     */
    refund(agentId, teamId, taskId, amount) {
        const alloc = this.allocations.get(agentId);
        if (!alloc) {
            return {
                success: false,
                reason: `No allocation for agent ${agentId}`
            };
        }
        if (amount > alloc.consumed) {
            return {
                success: false,
                reason: `Cannot refund ${amount}, only ${alloc.consumed} consumed`
            };
        }
        alloc.consumed -= amount;
        this._recordTransaction(agentId, teamId, taskId, amount, "refund", `Refunded for task ${taskId}`);
        return { success: true };
    }
    /**
     * Release reserved fuel (if reservation was cancelled)
     */
    release(agentId, teamId, taskId, amount) {
        const alloc = this.allocations.get(agentId);
        if (!alloc) {
            return {
                success: false,
                reason: `No allocation for agent ${agentId}`
            };
        }
        if (amount > alloc.reserved) {
            return {
                success: false,
                reason: `Cannot release ${amount}, only ${alloc.reserved} reserved`
            };
        }
        alloc.reserved -= amount;
        this._recordTransaction(agentId, teamId, taskId, amount, "release", `Released reservation for task ${taskId}`);
        return { success: true };
    }
    /**
     * Check if agent has sufficient fuel
     */
    hasSufficientFuel(agentId, amount) {
        const alloc = this.allocations.get(agentId);
        if (!alloc)
            return false;
        const available = alloc.budget - alloc.consumed - alloc.reserved;
        return amount <= available;
    }
    /**
     * Get fuel status for an agent
     */
    getStatus(agentId) {
        return this.allocations.get(agentId) ?? null;
    }
    /**
     * Get fuel statistics for a team
     */
    getTeamStats(teamId) {
        const teamAllocations = Array.from(this.allocations.values()).filter((a) => a.team_id === teamId);
        return {
            total_allocated: teamAllocations.reduce((sum, a) => sum + a.budget, 0),
            total_consumed: teamAllocations.reduce((sum, a) => sum + a.consumed, 0),
            total_reserved: teamAllocations.reduce((sum, a) => sum + a.reserved, 0),
            agent_count: teamAllocations.length
        };
    }
    /**
     * Get transaction history
     */
    getTransactions(agentId, teamId, limit = 100) {
        return this.transactions
            .filter((t) => {
            if (agentId && t.agent_id !== agentId)
                return false;
            if (teamId && t.team_id !== teamId)
                return false;
            return true;
        })
            .slice(-limit);
    }
    /**
     * Prune old transactions (for cleanup)
     */
    pruneTransactions(olderThanHours = 24) {
        const cutoff = Date.now() - olderThanHours * 3600000;
        const before = this.transactions.length;
        this.transactions = this.transactions.filter((t) => t.timestamp > cutoff);
        return before - this.transactions.length;
    }
    // ============= PRIVATE HELPERS =============
    _recordTransaction(agentId, teamId, taskId, amount, type, reason) {
        const transaction = {
            id: `tx-${randomUUID().slice(0, 8)}`,
            agent_id: agentId,
            team_id: teamId,
            task_id: taskId,
            amount,
            type,
            reason,
            timestamp: Date.now()
        };
        this.transactions.push(transaction);
        // Prune if cache is too large
        if (this.transactions.length > this.maxTransactions) {
            this.transactions = this.transactions.slice(-this.maxTransactions);
        }
    }
}
//# sourceMappingURL=fuel.js.map