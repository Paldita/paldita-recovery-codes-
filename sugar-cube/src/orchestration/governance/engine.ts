/**
 * Governance System
 * 
 * Manages per-agent runtime permissions, access control,
 * resource limits, and policy enforcement.
 */

import { randomUUID } from "crypto";
import type { AgentPermissions, GovernancePolicy } from "../types.js";

export class GovernanceEngine {
  private policies: Map<string, GovernancePolicy> = new Map();
  private permissions: Map<string, AgentPermissions> = new Map();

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
  }): GovernancePolicy {
    const policyId = `policy-${randomUUID().slice(0, 8)}`;

    const policy: GovernancePolicy = {
      id: policyId,
      name: config.name,
      description: config.description,
      team_id: config.team_id,
      permissions: [],
      audit_enabled: config.audit_enabled ?? true,
      enforce_sandbox: config.enforce_sandbox ?? true,
      max_delegation_depth: config.max_delegation_depth ?? 5,
      max_parallel_tasks: config.max_parallel_tasks ?? 10,
      created_at: Date.now()
    };

    this.policies.set(policyId, policy);
    return policy;
  }

  /**
   * Set permissions for an agent
   */
  setAgentPermissions(
    agentId: string,
    permissions: Partial<AgentPermissions>
  ): AgentPermissions {
    const full: AgentPermissions = {
      agent_id: agentId,
      ...permissions
    };

    this.permissions.set(agentId, full);
    return full;
  }

  /**
   * Check if an agent has permission for a specific operation
   */
  canExecute(
    agentId: string,
    operation: string,
    resource?: string
  ): { allowed: boolean; reason?: string } {
    const perms = this.permissions.get(agentId);
    if (!perms) {
      return { allowed: false, reason: "No permissions configured" };
    }

    // Check blocked tools
    if (
      perms.tool_permissions?.blocked.includes(operation)
    ) {
      return { allowed: false, reason: `Tool ${operation} is blocked` };
    }

    // Check allowed tools (if whitelist is defined)
    if (
      perms.tool_permissions?.allowed.length &&
      !perms.tool_permissions.allowed.includes(operation)
    ) {
      return { allowed: false, reason: `Tool ${operation} not in allowed list` };
    }

    // Check filesystem scope
    if (operation === "filesystem" && resource) {
      const fsScope = perms.filesystem_scope;
      if (fsScope) {
        const isAllowed = fsScope.allowed_paths.some((p: string) =>
          resource.startsWith(p)
        );
        if (!isAllowed) {
          return {
            allowed: false,
            reason: `Path ${resource} not in allowed scope`
          };
        }
        if (fsScope.readonly && operation.startsWith("write")) {
          return { allowed: false, reason: "Filesystem is read-only" };
        }
      }
    }

    // Check network access
    if (operation === "network") {
      if (!perms.network_access?.enabled) {
        return { allowed: false, reason: "Network access is disabled" };
      }
      if (resource && perms.network_access.allowed_domains) {
        const domainAllowed = perms.network_access.allowed_domains.some((d: string) =>
          resource.includes(d)
        );
        if (!domainAllowed) {
          return {
            allowed: false,
            reason: `Domain ${resource} not in allowed list`
          };
        }
      }
    }

    return { allowed: true };
  }

  /**
   * Check if agent can spawn child agents
   */
  canSpawn(
    agentId: string
  ): { allowed: boolean; limit?: number; reason?: string } {
    const perms = this.permissions.get(agentId);
    if (!perms?.spawn_authority?.enabled) {
      return { allowed: false, reason: "Spawn authority disabled" };
    }

    return {
      allowed: true,
      limit: perms.spawn_authority.max_per_hour
    };
  }

  /**
   * Get memory allocation for agent
   */
  getMemoryAllocation(agentId: string): number {
    const perms = this.permissions.get(agentId);
    return perms?.memory_scope?.personal_limit ?? 256; // MB
  }

  /**
   * Get fuel allocation for agent
   */
  getFuelAllocation(agentId: string): { per_task: number; per_hour: number } {
    const perms = this.permissions.get(agentId);
    return {
      per_task: perms?.fuel_allocation?.per_task ?? 100,
      per_hour: perms?.fuel_allocation?.per_hour ?? 1000
    };
  }

  /**
   * Get execution TTL for agent
   */
  getExecutionTTL(agentId: string): number {
    const perms = this.permissions.get(agentId);
    return perms?.execution_ttl_ms ?? 300000; // 5 minutes default
  }

  /**
   * Validate permissions for a team policy
   */
  validatePolicy(
    policyId: string
  ): { valid: boolean; errors: string[] } {
    const policy = this.policies.get(policyId);
    if (!policy) {
      return { valid: false, errors: ["Policy not found"] };
    }

    const errors: string[] = [];

    if (policy.max_delegation_depth < 1) {
      errors.push("max_delegation_depth must be >= 1");
    }

    if (policy.max_parallel_tasks < 1) {
      errors.push("max_parallel_tasks must be >= 1");
    }

    if (!policy.permissions.length) {
      errors.push("No agent permissions defined in policy");
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Apply a policy to a set of agents
   */
  applyPolicy(
    policyId: string,
    agentIds: string[]
  ): { applied: number; errors: string[] } {
    const policy = this.policies.get(policyId);
    if (!policy) {
      return { applied: 0, errors: ["Policy not found"] };
    }

    const errors: string[] = [];
    let applied = 0;

    for (const agentId of agentIds) {
      try {
        // Find or create permissions for agent
        const existing = this.permissions.get(agentId);
        if (!existing) {
          this.setAgentPermissions(agentId, {
            filesystem_scope: { allowed_paths: ["/tmp"], readonly: false },
            memory_scope: {
              team_shared: true,
              leader_only: false,
              personal_limit: 256
            },
            spawn_authority: { enabled: false, max_per_hour: 0 },
            tool_permissions: { allowed: [], blocked: [] },
            fuel_allocation: { per_task: 100, per_hour: 1000 }
          });
        }
        applied++;
      } catch (error) {
        errors.push(`Failed to apply policy to ${agentId}: ${error}`);
      }
    }

    return { applied, errors };
  }

  /**
   * Get agent permissions
   */
  getPermissions(agentId: string): AgentPermissions | null {
    return this.permissions.get(agentId) ?? null;
  }

  /**
   * Get policy for a team
   */
  getPolicyForTeam(teamId: string): GovernancePolicy | null {
    for (const policy of this.policies.values()) {
      if (policy.team_id === teamId) {
        return policy;
      }
    }
    return null;
  }
}
