/**
 * Enhanced Topology Manager with Ruflo-inspired patterns
 *
 * Supports hierarchical, mesh, and hybrid topologies for multi-agent orchestration.
 * Includes consensus protocols, cross-repository coordination, and advanced delegation.
 */
import { randomUUID } from "crypto";
export class TopologyManager {
    teams = new Map();
    agents = new Map();
    delegations = [];
    topologyConfigs = new Map();
    consensusProtocols = new Map();
    /**
     * Create a new team with advanced topology configuration
     */
    createTeam(config) {
        const teamId = `team-${randomUUID().slice(0, 8)}`;
        const topologyConfig = config.topology || {
            type: 'hierarchical',
            maxDepth: 5,
            maxConcurrent: 10,
            consensusRequired: false,
            crossRepoEnabled: false,
            eventStreaming: true
        };
        const team = {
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
        const leader = {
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
    getTeam(teamId) {
        return this.teams.get(teamId);
    }
    /**
     * Get an agent by ID
     */
    getAgent(agentId) {
        return this.agents.get(agentId);
    }
    /**
     * Create mesh topology connections between agents
     */
    createMeshConnections(teamId, agentIds) {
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
    createBidirectionalDelegation(agentA, agentB, teamId) {
        const delegationAB = {
            source_agent: agentA,
            target_team: teamId,
            task_scope: ['*'], // Full delegation
            approval_required: false,
            max_spawn_count: 10
        };
        const delegationBA = {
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
    addAgent(teamId, agentId, config = {}) {
        const team = this.teams.get(teamId);
        const topologyConfig = this.topologyConfigs.get(teamId);
        if (!team || !topologyConfig)
            return null;
        const agent = {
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
    calculateFuelBudget(team, topology) {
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
    calculateMemoryLimit(role) {
        switch (role) {
            case 'leader': return 1024;
            case 'subleader': return 512;
            case 'specialist': return 768;
            default: return 256;
        }
    }
    validateTopologyPlacement(agent, topology) {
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
    validateHierarchicalPlacement(agent) {
        if (!agent.parentId)
            return true; // Root level is fine
        const parent = this.agents.get(agent.parentId);
        if (!parent)
            return false;
        // Check hierarchy depth
        const team = this.teams.get(agent.teamId);
        if (!team)
            return false;
        return this._getHierarchyDepth(agent.id) <= team.max_depth;
    }
    /**
     * Initiate consensus protocol for decision making
     */
    async initiateConsensus(teamId, proposal) {
        const protocol = this.consensusProtocols.get(teamId);
        if (!protocol) {
            throw new Error(`No consensus protocol configured for team ${teamId}`);
        }
        const team = this.teams.get(teamId);
        if (!team)
            return false;
        // Simplified consensus implementation
        const votes = await this.collectVotes(team, proposal);
        const quorum = Math.ceil(team.members.length * protocol.quorumSize);
        return votes >= quorum;
    }
    async collectVotes(team, proposal) {
        // In real implementation, this would coordinate with actual agents
        // For now, simulate based on team size
        return Math.floor(team.members.length * 0.7); // 70% approval rate
    }
    /**
     * Enable cross-repository coordination
     */
    enableCrossRepo(teamId, repoConfigs) {
        const topologyConfig = this.topologyConfigs.get(teamId);
        if (!topologyConfig)
            return;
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
    getTopologyGraph(teamId) {
        const team = this.teams.get(teamId);
        const topologyConfig = this.topologyConfigs.get(teamId);
        if (!team || !topologyConfig)
            return {};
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
    buildTopologyEdges(team, topology) {
        const edges = [];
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
            case 'hybrid':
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
        return edges;
    }
    // ... existing methods remain the same but with enhanced validation
    /**
     * Validate team structure with topology awareness
     */
    validateTeamStructure(teamId) {
        const team = this.teams.get(teamId);
        const topologyConfig = this.topologyConfigs.get(teamId);
        if (!team)
            return { valid: false, errors: ["Team not found"], topology_warnings: [] };
        const errors = [];
        const topology_warnings = [];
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
                case 'mesh':
                    const meshConnections = this.buildTopologyEdges(team, topologyConfig);
                    if (meshConnections.length < team.members.length * (team.members.length - 1) / 2) {
                        topology_warnings.push("Incomplete mesh connections detected");
                    }
                    break;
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
    _getHierarchyDepth(agentId) {
        const agent = this.agents.get(agentId);
        if (!agent || !agent.parentId)
            return 0;
        return 1 + this._getHierarchyDepth(agent.parentId);
    }
}
//# sourceMappingURL=manager.js.map