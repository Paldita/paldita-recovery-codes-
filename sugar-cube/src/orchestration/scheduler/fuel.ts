/**
 * Fuel Scheduler
 * 
 * Manages fuel (computational resource credits) allocation, budgeting,
 * and consumption tracking across agents and teams.
 * Integrates with existing fuel system in Sugar Cube.
 */

import { randomUUID } from "crypto";

export interface FuelAllocation {
  agent_id: string;
  team_id: string;
  budget: number; // Total fuel allocated
  consumed: number; // Fuel already used
  reserved: number; // Fuel reserved for pending tasks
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

export class FuelScheduler {
  private allocations: Map<string, FuelAllocation> = new Map();
  private transactions: FuelTransaction[] = [];
  private readonly maxTransactions = 100000;

  /**
   * Initialize fuel allocation for an agent
   */
  allocateFuel(agentId: string, teamId: string, budget: number): FuelAllocation {
    const allocation: FuelAllocation = {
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
  reserve(
    agentId: string,
    teamId: string,
    taskId: string,
    amount: number
  ): { success: boolean; reason?: string } {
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
  consume(
    agentId: string,
    teamId: string,
    taskId: string,
    amount: number
  ): { success: boolean; reason?: string } {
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
  refund(
    agentId: string,
    teamId: string,
    taskId: string,
    amount: number
  ): { success: boolean; reason?: string } {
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
  release(
    agentId: string,
    teamId: string,
    taskId: string,
    amount: number
  ): { success: boolean; reason?: string } {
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
  hasSufficientFuel(agentId: string, amount: number): boolean {
    const alloc = this.allocations.get(agentId);
    if (!alloc) return false;

    const available = alloc.budget - alloc.consumed - alloc.reserved;
    return amount <= available;
  }

  /**
   * Get fuel status for an agent
   */
  getStatus(agentId: string): FuelAllocation | null {
    return this.allocations.get(agentId) ?? null;
  }

  /**
   * Get fuel statistics for a team
   */
  getTeamStats(teamId: string): {
    total_allocated: number;
    total_consumed: number;
    total_reserved: number;
    agent_count: number;
  } {
    const teamAllocations = Array.from(this.allocations.values()).filter(
      (a) => a.team_id === teamId
    );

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
  getTransactions(
    agentId?: string,
    teamId?: string,
    limit: number = 100
  ): FuelTransaction[] {
    return this.transactions
      .filter((t) => {
        if (agentId && t.agent_id !== agentId) return false;
        if (teamId && t.team_id !== teamId) return false;
        return true;
      })
      .slice(-limit);
  }

  /**
   * Prune old transactions (for cleanup)
   */
  pruneTransactions(olderThanHours: number = 24): number {
    const cutoff = Date.now() - olderThanHours * 3600000;
    const before = this.transactions.length;
    this.transactions = this.transactions.filter((t) => t.timestamp > cutoff);
    return before - this.transactions.length;
  }

  // ============= PRIVATE HELPERS =============

  private _recordTransaction(
    agentId: string,
    teamId: string,
    taskId: string,
    amount: number,
    type: FuelTransaction["type"],
    reason: string
  ): void {
    const transaction: FuelTransaction = {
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
