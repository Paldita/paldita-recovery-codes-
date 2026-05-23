/**
 * Enhanced Topology Manager with Ruflo-inspired patterns
 *
 * Supports hierarchical, mesh, and hybrid topologies for multi-agent orchestration.
 * Includes consensus protocols, cross-repository coordination, and advanced delegation.
 */
import type { TeamTopology, AgentNode } from "../types.js";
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
export declare class TopologyManager {
    private teams;
    private agents;
    private delegations;
    private topologyConfigs;
    private consensusProtocols;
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
    }): TeamTopology;
    /**
     * Get a team by ID
     */
    getTeam(teamId: string): TeamTopology | undefined;
    /**
     * Get an agent by ID
     */
    getAgent(agentId: string): AgentNode | undefined;
    /**
     * Create mesh topology connections between agents
     */
    createMeshConnections(teamId: string, agentIds: string[]): void;
    /**
     * Create bidirectional delegation for mesh topology
     */
    private createBidirectionalDelegation;
    /**
     * Add agent with topology-aware placement
     */
    addAgent(teamId: string, agentId: string, config?: {
        role?: 'leader' | 'subleader' | 'executor' | 'specialist';
        parentId?: string;
        capabilities?: string[];
        domain?: string;
    }): AgentNode | null;
    private calculateFuelBudget;
    private calculateMemoryLimit;
    private validateTopologyPlacement;
    private validateHierarchicalPlacement;
    /**
     * Initiate consensus protocol for decision making
     */
    initiateConsensus(teamId: string, proposal: any): Promise<boolean>;
    private collectVotes;
    /**
     * Enable cross-repository coordination
     */
    enableCrossRepo(teamId: string, repoConfigs: Array<{
        repoUrl: string;
        role: string;
        capabilities: string[];
    }>): void;
    /**
     * Get topology graph with advanced visualization
     */
    getTopologyGraph(teamId: string): Record<string, unknown>;
    private buildTopologyEdges;
    /**
     * Validate team structure with topology awareness
     */
    validateTeamStructure(teamId: string): {
        valid: boolean;
        errors: string[];
        topology_warnings: string[];
    };
    private _getHierarchyDepth;
}
//# sourceMappingURL=manager.d.ts.map