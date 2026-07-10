/**
 * Enhanced Topology Manager with Ruflo-inspired patterns
 *
 * Supports hierarchical, mesh, and hybrid topologies for multi-agent orchestration.
 * Includes consensus protocols, cross-repository coordination, and advanced delegation.
 */

import { randomUUID } from "crypto";
import type { TeamTopology, AgentNode, DelegationMap } from "../types.js";

export type TopologyType = 'hierarchical' | 'mesh' | 'hybrid' | 'flat';

export interface TopologyConfig {
  type: TopologyType;
  maxDepth?: number;
  maxConcurrent?: number;
  consensusRequired?: boolean;
  crossRepoEnabled?: boolean;
  eventStreaming?: boolean;
}

export interface ConsensusProtocol {
  type: 'raft' | 'paxos' | 'gossip' | 'centralized';
  quorumSize: number;
  timeout: number;
}

export class TopologyManager {
  private teams: Map<string, TeamTopology> = new Map();
  private agents: Map<string, AgentNode> = new Map();
  private delegations: DelegationMap[] = [];
  private topologyConfigs: Map<string, TopologyConfig> = new Map();
  private consensusProtocols: Map<string, ConsensusProtocol> = new Map();

  /**
   * Create a new team with advanced topology configuration
   */
  createTeam(config: {
    name: string;
    description?: string;
    leader_id: string;
    topology?: TopologyConfig;
    max_depth?: number;
    max_concurrent?: number;
    fuel_pool?: number;
    consensus?: ConsensusProtocol;
  }): TeamTopology {
    const teamId = `team-${randomUUID().slice(0, 8)}`;

    const topologyConfig: TopologyConfig = config.topology || {
      type: 'hierarchical',
      maxDepth: 5,
      maxConcurrent: 10,
      consensusRequired: false,
      crossRepoEnabled: false,
      eventStreaming: true
    };

    const team: TeamTopology = {
      id: teamId,
      name: config.name,
      description: config.description,
      leader_id: config.leader_id,
      subleaders: [],
      members: [],
      max_depth: config.max_depth ?? topologyConfig.maxDepth ?? 5,
      max_concurrent: config.max_concurrent ?? topologyConfig.maxConcurrent ?? 10,
      fuel_pool: config.fuel_pool ?? 10000,
      created_at: Date.now(),
      updated_at: Date.now()
    };

    this.teams.set(teamId, team);
    this.topologyConfigs.set(teamId, topologyConfig);

    if (config.consensus) {
      this.consensusProtocols.set(teamId, config.consensus);
    }

    // Register leader as an agent node
    const leader: AgentNode = {
      id: config.leader_id,
      name: `Leader-${teamId}`,
      role: "leader",
      teamId,
      fuel_budget: config.fuel_pool ?? 10000,
      memory_limit: 1024,
      spawn_authority: true,
      created_at: Date.now(),
      status: "idle"
    };

    this.agents.set(config.leader_id, leader);
    team.members.push(leader);

    return team;
  }

  /**
   * Get a team by ID
   */
  getTeam(teamId: string): TeamTopology | undefined {
    return this.teams.get(teamId);
  }

  /**
   * Get all teams currently managed by topology
   */
  getTeams(): TeamTopology[] {
    return Array.from(this.teams.values());
  }

  /**
   * Get all agents currently registered in topology
   */
  getAgents(): AgentNode[] {
    return Array.from(this.agents.values());
  }

  /**
   * Get an agent by ID
   */
  getAgent(agentId: string): AgentNode | undefined {
    return this.agents.get(agentId);
  }

  /**
   * Create mesh topology connections between agents
   */
  createMeshConnections(teamId: string, agentIds: string[]): void {
    const topologyConfig = this.topologyConfigs.get(teamId);
    if (!topologyConfig || topologyConfig.type !== 'mesh') {
      throw new Error(`Team ${teamId} is not configured for mesh topology`);
    }

    // In mesh topology, create bidirectional connections between all agents
    for (let i = 0; i < agentIds.length; i++) {
      for (let j = i + 1; j < agentIds.length; j++) {
        this.createBidirectionalDelegation(agentIds[i], agentIds[j], teamId);
      }
    }
  }

  /**
   * Create bidirectional delegation for mesh topology
   */
  private createBidirectionalDelegation(agentA: string, agentB: string, teamId: string): void {
    const delegationAB: DelegationMap = {
      source_agent: agentA,
      target_team: teamId,
      task_scope: ['*'], // Full delegation
      approval_required: false,
      max_spawn_count: 10
    };

    const delegationBA: DelegationMap = {
      source_agent: agentB,
      target_team: teamId,
      task_scope: ['*'],
      approval_required: false,
      max_spawn_count: 10
    };

    this.delegations.push(delegationAB, delegationBA);
  }

  /**
   * Add agent with topology-aware placement
   */
  addAgent(
    teamId: string,
    agentId: string,
    config: {
      role?: 'leader' | 'subleader' | 'executor' | 'specialist';
      parentId?: string;
      capabilities?: string[];
      domain?: string;
    } = {}
  ): AgentNode | null {
    const team = this.teams.get(teamId);
    const topologyConfig = this.topologyConfigs.get(teamId);

    if (!team || !topologyConfig) return null;

    const agent: AgentNode = {
      id: agentId,
      name: `${config.role || 'Agent'}-${teamId}`,
      role: config.role || 'executor',
      teamId,
      parentId: config.parentId,
      fuel_budget: this.calculateFuelBudget(team, topologyConfig),
      memory_limit: this.calculateMemoryLimit(config.role),
      spawn_authority: config.role === 'leader' || config.role === 'subleader',
      capabilities: config.capabilities,
      domain: config.domain,
      created_at: Date.now(),
      status: "idle"
    };

    // Topology-specific placement validation
    if (!this.validateTopologyPlacement(agent, topologyConfig)) {
      throw new Error(`Invalid agent placement for ${topologyConfig.type} topology`);
    }

    this.agents.set(agentId, agent);
    team.members.push(agent);
    team.updated_at = Date.now();

    // Update team structure based on role
    if (config.role === 'subleader') {
      team.subleaders.push(agentId);
    }

    return agent;
  }

  private calculateFuelBudget(team: TeamTopology, topology: TopologyConfig): number {
    switch (topology.type) {
      case 'hierarchical':
        return Math.floor(team.fuel_pool / (team.members.length + 1));
      case 'mesh':
        return Math.floor(team.fuel_pool / team.members.length);
      case 'flat':
        return Math.floor(team.fuel_pool / team.members.length);
      case 'hybrid':
        return Math.floor(team.fuel_pool / (team.members.length * 1.5));
      default:
        return 1000;
    }
  }

  private calculateMemoryLimit(role?: string): number {
    switch (role) {
      case 'leader': return 1024;
      case 'subleader': return 512;
      case 'specialist': return 768;
      default: return 256;
    }
  }

  private validateTopologyPlacement(agent: AgentNode, topology: TopologyConfig): boolean {
    switch (topology.type) {
      case 'hierarchical':
        return this.validateHierarchicalPlacement(agent);
      case 'mesh':
        return true; // Mesh allows flexible connections
      case 'flat':
        return !agent.parentId; // Flat topology has no hierarchy
      case 'hybrid':
        return true; // Hybrid allows both
      default:
        return false;
    }
  }

  private validateHierarchicalPlacement(agent: AgentNode): boolean {
    if (!agent.parentId) return true; // Root level is fine

    const parent = this.agents.get(agent.parentId);
    if (!parent) return false;

    // Check hierarchy depth
    const team = this.teams.get(agent.teamId);
    if (!team) return false;

    return this._getHierarchyDepth(agent.id) <= team.max_depth;
  }

  /**
   * Initiate consensus protocol for decision making
   */
  async initiateConsensus(teamId: string, proposal: any): Promise<boolean> {
    const protocol = this.consensusProtocols.get(teamId);
    if (!protocol) {
      throw new Error(`No consensus protocol configured for team ${teamId}`);
    }

    const team = this.teams.get(teamId);
    if (!team) return false;

    // Simplified consensus implementation
    const votes = await this.collectVotes(team, proposal);
    const quorum = Math.ceil(team.members.length * protocol.quorumSize);

    return votes >= quorum;
  }

  private async collectVotes(team: TeamTopology, proposal: any): Promise<number> {
    // In real implementation, this would coordinate with actual agents
    // For now, simulate based on team size
    return Math.floor(team.members.length * 0.7); // 70% approval rate
  }

  /**
   * Enable cross-repository coordination
   */
  enableCrossRepo(teamId: string, repoConfigs: Array<{
    repoUrl: string;
    role: string;
    capabilities: string[];
  }>): void {
    const topologyConfig = this.topologyConfigs.get(teamId);
    if (!topologyConfig) return;

    topologyConfig.crossRepoEnabled = true;

    // Create virtual agents for cross-repo coordination
    repoConfigs.forEach(repo => {
      const virtualAgentId = `cross-repo-${randomUUID().slice(0, 8)}`;
      this.addAgent(teamId, virtualAgentId, {
        role: 'specialist',
        capabilities: repo.capabilities,
        domain: repo.repoUrl
      });
    });
  }

  /**
   * Get topology graph with advanced visualization
   */
  getTopologyGraph(teamId: string): Record<string, unknown> {
    const team = this.teams.get(teamId);
    const topologyConfig = this.topologyConfigs.get(teamId);

    if (!team || !topologyConfig) return {};

    const graph = {
      team_id: team.id,
      team_name: team.name,
      topology_type: topologyConfig.type,
      consensus_enabled: !!this.consensusProtocols.get(teamId),
      cross_repo_enabled: topologyConfig.crossRepoEnabled,
      event_streaming: topologyConfig.eventStreaming,
      nodes: team.members.map(m => ({
        id: m.id,
        name: m.name,
        role: m.role,
        parent_id: m.parentId,
        capabilities: m.capabilities,
        domain: m.domain,
        status: m.status
      })),
      edges: this.buildTopologyEdges(team, topologyConfig),
      delegations: this.delegations
        .filter(d => d.source_agent && this.agents.get(d.source_agent)?.teamId === teamId)
        .map(d => ({
          source: d.source_agent,
          target_team: d.target_team,
          scope: d.task_scope,
          approval_required: d.approval_required
        }))
    };

    return graph;
  }

  private buildTopologyEdges(team: TeamTopology, topology: TopologyConfig): Array<{from: string, to: string, type: string}> {
    const edges: Array<{from: string, to: string, type: string}> = [];

    switch (topology.type) {
      case 'hierarchical':
        // Parent-child relationships
        team.members.forEach(member => {
          if (member.parentId) {
            edges.push({ from: member.parentId, to: member.id, type: 'hierarchy' });
          }
        });
        break;

      case 'mesh':
        // All-to-all connections
        for (let i = 0; i < team.members.length; i++) {
          for (let j = i + 1; j < team.members.length; j++) {
            edges.push({
              from: team.members[i].id,
              to: team.members[j].id,
              type: 'mesh'
            });
          }
        }
        break;

      case 'hybrid': {
        // Hierarchical + some mesh connections
        team.members.forEach(member => {
          if (member.parentId) {
            edges.push({ from: member.parentId, to: member.id, type: 'hierarchy' });
          }
        });
        // Add cross-level connections for key agents
        const leaders = team.members.filter(m => m.role === 'leader' || m.role === 'subleader');
        leaders.forEach(leader => {
          leaders.forEach(other => {
            if (leader.id !== other.id) {
              edges.push({ from: leader.id, to: other.id, type: 'coordination' });
            }
          });
        });
        break;
      }
    }

    return edges;
  }

  // ... existing methods remain the same but with enhanced validation

  /**
   * Validate team structure with topology awareness
   */
  validateTeamStructure(teamId: string): {
    valid: boolean;
    errors: string[];
    topology_warnings: string[];
  } {
    const team = this.teams.get(teamId);
    const topologyConfig = this.topologyConfigs.get(teamId);

    if (!team) return { valid: false, errors: ["Team not found"], topology_warnings: [] };

    const errors: string[] = [];
    const topology_warnings: string[] = [];

    // Basic validation
    if (!this.agents.has(team.leader_id)) {
      errors.push("Team leader not found");
    }

    // Topology-specific validation
    if (topologyConfig) {
      switch (topologyConfig.type) {
        case 'hierarchical':
          if (team.members.some(m => !m.parentId && m.id !== team.leader_id)) {
            topology_warnings.push("Non-leader agents without parents in hierarchical topology");
          }
          break;
        case 'mesh': {
          const meshConnections = this.buildTopologyEdges(team, topologyConfig);
          if (meshConnections.length < team.members.length * (team.members.length - 1) / 2) {
            topology_warnings.push("Incomplete mesh connections detected");
          }
          break;
        }
      }
    }

    // Check consensus requirements
    if (this.consensusProtocols.has(teamId) && team.members.length < 3) {
      topology_warnings.push("Consensus protocols require minimum 3 agents");
    }

    return {
      valid: errors.length === 0,
      errors,
      topology_warnings
    };
  }

  /**
   * Add a subleader to a team
   */
  addSubleader(teamId: string, agentId: string, config?: { max_children?: number }): AgentNode | null {
    const team = this.teams.get(teamId);
    if (!team) return null;

    // Validate no circular delegation
    if (this._hasCircularDelegation(agentId, teamId)) {
      throw new Error(`Circular delegation detected for agent ${agentId}`);
    }

    const subleader: AgentNode = {
      id: agentId,
      name: `Subleader-${teamId}`,
      role: "subleader",
      teamId,
      parentId: team.leader_id,
      fuel_budget: Math.floor(team.fuel_pool / 2),
      memory_limit: 1024,
      spawn_authority: true,
      max_children: config?.max_children ?? 5,
      created_at: Date.now(),
      status: "idle"
    };

    this.agents.set(agentId, subleader);
    team.subleaders.push(agentId);
    return subleader;
  }

  /**
   * Add an executor agent to a team
   */
  addExecutor(teamId: string, agentId: string, parentId?: string): AgentNode | null {
    const team = this.teams.get(teamId);
    if (!team) return null;

    const executor: AgentNode = {
      id: agentId,
      name: `Executor-${teamId}`,
      role: "executor",
      teamId,
      parentId: parentId || team.leader_id,
      fuel_budget: Math.floor(team.fuel_pool / 4),
      memory_limit: 512,
      spawn_authority: false,
      created_at: Date.now(),
      status: "idle"
    };

    this.agents.set(agentId, executor);
    team.members.push(executor);
    return executor;
  }

  /**
   * Get team topology graph
   */
  getTeamGraph(teamId: string): { nodes: AgentNode[]; edges: Array<{ from: string; to: string; type: string }> } {
    const team = this.teams.get(teamId);
    if (!team) return { nodes: [], edges: [] };

    const nodes = team.members;
    const edges: Array<{ from: string; to: string; type: string }> = [];

    for (const agent of nodes) {
      if (agent.parentId) {
        edges.push({ from: agent.parentId, to: agent.id, type: 'hierarchy' });
      }
    }

    return { nodes, edges };
  }

  private _getHierarchyDepth(agentId: string): number {
    const agent = this.agents.get(agentId);
    if (!agent || !agent.parentId) return 0;
    return 1 + this._getHierarchyDepth(agent.parentId);
  }

  private _hasCircularDelegation(agentId: string, teamId: string): boolean {
    const agent = this.agents.get(agentId);
    if (!agent) return false;
    
    // Check if agent is already in the team
    if (agent.teamId === teamId) return true;
    
    // Check delegation chain for cycles
    const delegations = this.delegations.filter(d => d.source_agent === agentId);
    for (const delegation of delegations) {
      if (delegation.target_team === teamId) return true;
    }
    
    return false;
  }
}
