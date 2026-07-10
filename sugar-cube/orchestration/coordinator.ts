/**
 * Orchestration Coordinator - Integrated from Legacy
 * 
 * Manages distributed coordination, consensus, and synchronization
 * across multiple agents and execution contexts.
 * 
 * Features:
 * - Topology-aware coordination
 * - Leader election and failover
 * - Distributed consensus
 * - Execution synchronization
 */

import { EventEmitter } from 'events';

export interface CoordinationEvent {
  type: 'election' | 'sync' | 'consensus' | 'heartbeat' | 'failure';
  agentId: string;
  timestamp: Date;
  data: Record<string, any>;
}

export interface LeaderInfo {
  leaderId: string;
  epoch: number;
  electedAt: Date;
  healthScore: number;
}

export class OrchestrationCoordinator extends EventEmitter {
  private agentRegistry: Map<string, AgentNode> = new Map();
  private currentLeader: LeaderInfo | null = null;
  private readonly heartbeatInterval = 5000; // 5 seconds
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  /**
   * Register an agent node in the coordination system
   */
  registerAgent(agentId: string, metadata: Record<string, any> = {}): void {
    const node: AgentNode = {
      id: agentId,
      registered: new Date(),
      lastHeartbeat: new Date(),
      healthScore: 100,
      metadata,
      state: 'ready',
    };

    this.agentRegistry.set(agentId, node);
    this.emit('agent:registered', { agentId, node });

    // Start heartbeat monitoring
    if (!this.heartbeatTimer) {
      this.startHeartbeatMonitoring();
    }
  }

  /**
   * Unregister an agent
   */
  unregisterAgent(agentId: string): void {
    this.agentRegistry.delete(agentId);
    this.emit('agent:unregistered', { agentId });
  }

  /**
   * Initiate leader election
   */
  async electLeader(): Promise<LeaderInfo> {
    const candidates = Array.from(this.agentRegistry.values())
      .filter(node => node.state === 'ready' && node.healthScore > 50)
      .sort((a, b) => b.healthScore - a.healthScore);

    if (candidates.length === 0) {
      throw new Error('No eligible candidates for leader election');
    }

    const elected = candidates[0];
    const epoch = (this.currentLeader?.epoch ?? 0) + 1;

    this.currentLeader = {
      leaderId: elected.id,
      epoch,
      electedAt: new Date(),
      healthScore: elected.healthScore,
    };

    this.emit('leader:elected', this.currentLeader);
    return this.currentLeader;
  }

  /**
   * Get current leader
   */
  getLeader(): LeaderInfo | null {
    return this.currentLeader;
  }

  /**
   * Heartbeat from agent
   */
  recordHeartbeat(agentId: string, healthScore: number): void {
    const node = this.agentRegistry.get(agentId);
    if (node) {
      node.lastHeartbeat = new Date();
      node.healthScore = Math.max(0, Math.min(100, healthScore));
    }
  }

  /**
   * Start monitoring agent heartbeats
   */
  private startHeartbeatMonitoring(): void {
    this.heartbeatTimer = setInterval(() => {
      const now = new Date();
      const timeout = 15000; // 15 seconds

      for (const [agentId, node] of this.agentRegistry.entries()) {
        const timeSinceHeartbeat = now.getTime() - node.lastHeartbeat.getTime();

        if (timeSinceHeartbeat > timeout) {
          node.state = 'unhealthy';
          node.healthScore = Math.max(0, node.healthScore - 20);
          this.emit('agent:unhealthy', { agentId, node });

          if (this.currentLeader?.leaderId === agentId) {
            // Leader failure detected, trigger new election
            this.electLeader().catch(err =>
              console.error('Leader election failed:', err)
            );
          }
        } else if (node.state === 'unhealthy' && timeSinceHeartbeat < 5000) {
          node.state = 'ready';
          this.emit('agent:healthy', { agentId, node });
        }
      }
    }, this.heartbeatInterval);
  }

  /**
   * Stop heartbeat monitoring
   */
  stopHeartbeatMonitoring(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  /**
   * Get all registered agents
   */
  getAgents(): AgentNode[] {
    return Array.from(this.agentRegistry.values());
  }

  /**
   * Get agent by ID
   */
  getAgent(agentId: string): AgentNode | undefined {
    return this.agentRegistry.get(agentId);
  }

  /**
   * Synchronize state across agents
   */
  async syncState(state: Record<string, any>): Promise<void> {
    const readyAgents = Array.from(this.agentRegistry.values())
      .filter(node => node.state === 'ready');

    if (readyAgents.length === 0) {
      throw new Error('No ready agents for state synchronization');
    }

    // Broadcast state to all agents
    for (const agent of readyAgents) {
      this.emit('sync:state', { agentId: agent.id, state });
    }
  }

  /**
   * Get coordination statistics
   */
  getStats(): CoordinationStats {
    const agents = Array.from(this.agentRegistry.values());
    const readyCount = agents.filter(a => a.state === 'ready').length;
    const unhealthyCount = agents.filter(a => a.state === 'unhealthy').length;
    const avgHealthScore = agents.length > 0 ? agents.reduce((sum, a) => sum + a.healthScore, 0) / agents.length : 0;

    return {
      totalAgents: agents.length,
      readyAgents: readyCount,
      unhealthyAgents: unhealthyCount,
      averageHealthScore: avgHealthScore,
      hasLeader: this.currentLeader !== null,
      currentLeader: this.currentLeader,
    };
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.stopHeartbeatMonitoring();
    this.agentRegistry.clear();
    this.currentLeader = null;
  }
}

interface AgentNode {
  id: string;
  registered: Date;
  lastHeartbeat: Date;
  healthScore: number;
  metadata: Record<string, any>;
  state: 'ready' | 'unhealthy' | 'disconnected';
}

interface CoordinationStats {
  totalAgents: number;
  readyAgents: number;
  unhealthyAgents: number;
  averageHealthScore: number;
  hasLeader: boolean;
  currentLeader: LeaderInfo | null;
}

export type { AgentNode, CoordinationStats };
