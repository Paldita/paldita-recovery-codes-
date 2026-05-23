/**
 * Enhanced Event Bus & Coordination with Streaming Support
 *
 * Central event hub for orchestration lifecycle events,
 * task coordination messages, and failure propagation.
 * Supports streaming tool execution and auto-compact context compression.
 */

import { randomUUID } from "crypto";
import type { OrchestrationEvent, OrchestrationEventType, CoordinationMessage } from "../types.js";

export interface StreamingExecution {
  id: string;
  taskId: string;
  agentId: string;
  toolName: string;
  startTime: number;
  status: 'running' | 'completed' | 'failed';
  chunks: StreamingChunk[];
  finalResult?: any;
  error?: string;
}

export interface StreamingChunk {
  id: string;
  timestamp: number;
  type: 'stdout' | 'stderr' | 'result' | 'progress';
  data: any;
  sequence: number;
}

export interface ContextCompression {
  strategy: 'reactive' | 'micro' | 'trimmed' | 'none';
  threshold: number; // Token/context size threshold
  compressionRatio: number;
  lastCompressed: number;
}

interface ContextBuffer {
  sessionId: string;
  messages: Array<{
    content: any;
    tokens: number;
    timestamp: number;
  }>;
  totalTokens: number;
  lastActivity: number;
  compressed: boolean;
}

export class EventBus {
  private events: OrchestrationEvent[] = [];
  private messages: CoordinationMessage[] = [];
  private listeners: Map<OrchestrationEventType, Set<(evt: OrchestrationEvent) => void>> = new Map();
  private readonly maxEvents = 10000;

  // Streaming and compression features
  private activeStreams: Map<string, StreamingExecution> = new Map();
  private contextBuffers: Map<string, ContextBuffer> = new Map();
  private compressionConfigs: Map<string, ContextCompression> = new Map();

  constructor() {
    // Start background compression task
    this.startAutoCompression();
  }

  /**
   * Start streaming tool execution
   */
  startStreamingExecution(taskId: string, agentId: string, toolName: string): string {
    const streamId = `stream-${randomUUID().slice(0, 8)}`;

    const stream: StreamingExecution = {
      id: streamId,
      taskId,
      agentId,
      toolName,
      startTime: Date.now(),
      status: 'running',
      chunks: []
    };

    this.activeStreams.set(streamId, stream);

    // Emit streaming start event
    this.emit('task.started', agentId, 'system', {
      streamId,
      taskId,
      toolName,
      type: 'streaming_execution'
    });

    return streamId;
  }

  /**
   * Add chunk to streaming execution
   */
  addStreamChunk(streamId: string, type: StreamingChunk['type'], data: any): void {
    const stream = this.activeStreams.get(streamId);
    if (!stream) return;

    const chunk: StreamingChunk = {
      id: `chunk-${randomUUID().slice(0, 6)}`,
      timestamp: Date.now(),
      type,
      data,
      sequence: stream.chunks.length
    };

    stream.chunks.push(chunk);

    // Emit chunk event for real-time updates
    this.emit('task.started', stream.agentId, 'system', {
      streamId,
      chunk,
      type: 'stream_chunk'
    });
  }

  /**
   * Complete streaming execution
   */
  completeStreamingExecution(streamId: string, result?: any, error?: string): void {
    const stream = this.activeStreams.get(streamId);
    if (!stream) return;

    stream.status = error ? 'failed' : 'completed';
    stream.finalResult = result;
    stream.error = error;

    // Emit completion event
    this.emit(error ? 'task.failed' : 'task.completed', stream.agentId, 'system', {
      streamId,
      result,
      error,
      duration: Date.now() - stream.startTime,
      chunkCount: stream.chunks.length
    });

    // Clean up after delay
    setTimeout(() => {
      this.activeStreams.delete(streamId);
    }, 300000); // Keep for 5 minutes
  }

  /**
   * Get streaming execution status
   */
  getStreamingStatus(streamId: string): StreamingExecution | null {
    return this.activeStreams.get(streamId) || null;
  }

  /**
   * Initialize context buffer for auto-compression
   */
  initializeContextBuffer(sessionId: string, config: ContextCompression): void {
    const buffer: ContextBuffer = {
      sessionId,
      messages: [],
      totalTokens: 0,
      lastActivity: Date.now(),
      compressed: false
    };

    this.contextBuffers.set(sessionId, buffer);
    this.compressionConfigs.set(sessionId, config);
  }

  /**
   * Add message to context buffer
   */
  addToContextBuffer(sessionId: string, message: any, tokenCount: number): void {
    const buffer = this.contextBuffers.get(sessionId);
    const config = this.compressionConfigs.get(sessionId);

    if (!buffer || !config) return;

    buffer.messages.push({
      content: message,
      tokens: tokenCount,
      timestamp: Date.now()
    });

    buffer.totalTokens += tokenCount;
    buffer.lastActivity = Date.now();

    // Check if compression is needed
    if (buffer.totalTokens > config.threshold && !buffer.compressed) {
      this.compressContextBuffer(sessionId);
    }
  }

  /**
   * Compress context buffer using configured strategy
   */
  private compressContextBuffer(sessionId: string): void {
    const buffer = this.contextBuffers.get(sessionId);
    const config = this.compressionConfigs.get(sessionId);

    if (!buffer || !config) return;

    const originalTokens = buffer.totalTokens;

    switch (config.strategy) {
      case 'reactive':
        this.compressReactive(buffer);
        break;
      case 'micro':
        this.compressMicro(buffer);
        break;
      case 'trimmed':
        this.compressTrimmed(buffer);
        break;
    }

    config.lastCompressed = Date.now();
    config.compressionRatio = buffer.totalTokens / originalTokens;
    buffer.compressed = true;

    // Emit compression event
    this.emit('memory.alert', 'system', 'system', {
      sessionId,
      strategy: config.strategy,
      originalTokens,
      compressedTokens: buffer.totalTokens,
      ratio: config.compressionRatio
    });
  }

  private compressReactive(buffer: ContextBuffer): void {
    // Remove messages older than 1 hour
    const cutoff = Date.now() - 3600000;
    buffer.messages = buffer.messages.filter(msg => msg.timestamp > cutoff);
    buffer.totalTokens = buffer.messages.reduce((sum, msg) => sum + msg.tokens, 0);
  }

  private compressMicro(buffer: ContextBuffer): void {
    // Merge similar consecutive messages
    const merged: typeof buffer.messages = [];
    let currentGroup: typeof buffer.messages = [];

    for (const msg of buffer.messages) {
      if (currentGroup.length === 0 ||
          this.areSimilarMessages(currentGroup[0], msg)) {
        currentGroup.push(msg);
      } else {
        if (currentGroup.length > 1) {
          // Merge group into single message
          merged.push(this.mergeMessageGroup(currentGroup));
        } else {
          merged.push(currentGroup[0]);
        }
        currentGroup = [msg];
      }
    }

    // Handle last group
    if (currentGroup.length > 1) {
      merged.push(this.mergeMessageGroup(currentGroup));
    } else if (currentGroup.length === 1) {
      merged.push(currentGroup[0]);
    }

    buffer.messages = merged;
    buffer.totalTokens = merged.reduce((sum, msg) => sum + msg.tokens, 0);
  }

  private compressTrimmed(buffer: ContextBuffer): void {
    // Aggressive compression: keep only recent and important messages
    const recentCutoff = Date.now() - 1800000; // 30 minutes
    const importantMessages = buffer.messages.filter(msg =>
      msg.timestamp > recentCutoff || this.isImportantMessage(msg)
    );

    // Sort by importance and recency
    importantMessages.sort((a, b) => {
      const aScore = this.calculateMessageImportance(a);
      const bScore = this.calculateMessageImportance(b);
      return bScore - aScore;
    });

    // Keep top messages up to 50% of original token count
    const targetTokens = Math.floor(buffer.totalTokens * 0.5);
    let selectedTokens = 0;
    const selected: typeof buffer.messages = [];

    for (const msg of importantMessages) {
      if (selectedTokens + msg.tokens <= targetTokens) {
        selected.push(msg);
        selectedTokens += msg.tokens;
      }
    }

    buffer.messages = selected;
    buffer.totalTokens = selectedTokens;
  }

  private areSimilarMessages(msg1: any, msg2: any): boolean {
    // Simple similarity check - could be enhanced with embeddings
    const content1 = JSON.stringify(msg1.content).toLowerCase();
    const content2 = JSON.stringify(msg2.content).toLowerCase();
    const words1 = content1.split(/\s+/);
    const words2 = content2.split(/\s+/);

    const commonWords = words1.filter(word => words2.includes(word));
    return commonWords.length / Math.max(words1.length, words2.length) > 0.3;
  }

  private mergeMessageGroup(group: any[]): any {
    return {
      content: { merged: true, count: group.length, summary: 'Similar messages compressed' },
      tokens: Math.ceil(group.reduce((sum, msg) => sum + msg.tokens, 0) / group.length),
      timestamp: group[0].timestamp
    };
  }

  private isImportantMessage(msg: any): boolean {
    const content = JSON.stringify(msg.content).toLowerCase();
    return content.includes('error') || content.includes('failed') ||
           content.includes('important') || content.includes('critical');
  }

  private calculateMessageImportance(msg: any): number {
    let score = msg.timestamp / 1000; // Recency bias

    if (this.isImportantMessage(msg)) score *= 2;
    if (msg.tokens > 100) score *= 1.5; // Longer messages are more important

    return score;
  }

  private startAutoCompression(): void {
    const interval = setInterval(() => {
      for (const [sessionId, buffer] of this.contextBuffers) {
        const config = this.compressionConfigs.get(sessionId);
        if (config && buffer.totalTokens > config.threshold && !buffer.compressed) {
          this.compressContextBuffer(sessionId);
        }
      }
    }, 300000); // Check every 5 minutes
    interval.unref?.();
  }

  // ... existing methods remain the same

  /**
   * Emit an orchestration event
   */
  emit(
    type: OrchestrationEventType,
    source_agent: string,
    team_id: string,
    data: Record<string, unknown>,
    severity: "info" | "warning" | "error" | "critical" = "info"
  ): OrchestrationEvent {
    const event: OrchestrationEvent = {
      id: `evt-${randomUUID().slice(0, 8)}`,
      type,
      source_agent,
      team_id,
      timestamp: Date.now(),
      data,
      severity
    };

    this.events.push(event);

    // Prune old events if cache is too large
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(-this.maxEvents);
    }

    // Trigger listeners
    const handlers = this.listeners.get(type);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(event);
        } catch (error) {
          console.error(`Event listener error for ${type}:`, error);
        }
      }
    }

    return event;
  }

  /**
   * Subscribe to specific event types
   */
  on(
    type: OrchestrationEventType,
    handler: (evt: OrchestrationEvent) => void
  ): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }

    this.listeners.get(type)!.add(handler);

    // Return unsubscribe function
    return () => {
      this.listeners.get(type)?.delete(handler);
    };
  }

  /**
   * Send a coordination message from one agent to another
   */
  sendMessage(
    from_agent: string,
    to_agent: string | null,
    type: CoordinationMessage["type"],
    payload: unknown,
    ttl_ms?: number
  ): CoordinationMessage {
    const message: CoordinationMessage = {
      id: `msg-${randomUUID().slice(0, 8)}`,
      from_agent,
      to_agent: to_agent || undefined,
      type,
      payload,
      timestamp: Date.now(),
      ttl_ms
    };

    this.messages.push(message);

    // Prune expired messages
    this._pruneExpiredMessages();

    return message;
  }

  /**
   * Broadcast a message to all agents in a team
   */
  broadcastToTeam(
    from_agent: string,
    team_id: string,
    type: CoordinationMessage["type"],
    payload: unknown,
    ttl_ms?: number
  ): CoordinationMessage {
    const message: CoordinationMessage = {
      id: `msg-${randomUUID().slice(0, 8)}`,
      from_agent,
      broadcast_team: team_id,
      type,
      payload,
      timestamp: Date.now(),
      ttl_ms
    };

    this.messages.push(message);
    this._pruneExpiredMessages();

    return message;
  }

  /**
   * Get messages for an agent
   */
  getMessagesFor(agentId: string): CoordinationMessage[] {
    const now = Date.now();

    return this.messages.filter((msg) => {
      // Check if message is for this agent or broadcast to team
      const isDirectMessage = msg.to_agent === agentId;
      const isExpired = msg.ttl_ms && now - msg.timestamp > msg.ttl_ms;

      if (isExpired) return false;
      if (isDirectMessage) return true;

      return false;
    });
  }

  /**
   * Acknowledge a message (mark as read)
   */
  acknowledgeMessage(messageId: string): void {
    const msg = this.messages.find((m) => m.id === messageId);
    if (msg) {
      // Mark acknowledged by removing (or could add an ack_time field)
      this.messages = this.messages.filter((m) => m.id !== messageId);
    }
  }

  /**
   * Get recent events
   */
  getEvents(
    type?: OrchestrationEventType,
    teamId?: string,
    limit: number = 100
  ): OrchestrationEvent[] {
    return this.events
      .filter((evt) => {
        if (type && evt.type !== type) return false;
        if (teamId && evt.team_id !== teamId) return false;
        return true;
      })
      .slice(-limit);
  }

  /**
   * Clear old events (for cleanup)
   */
  pruneEvents(olderThanMs: number = 3600000): number {
    const cutoff = Date.now() - olderThanMs;
    const before = this.events.length;
    this.events = this.events.filter((evt) => evt.timestamp > cutoff);
    return before - this.events.length;
  }

  /**
   * Get event summary for a team
   */
  getTeamSummary(
    teamId: string
  ): { total_events: number; by_type: Record<string, number> } {
    const teamEvents = this.events.filter((evt) => evt.team_id === teamId);

    const by_type: Record<string, number> = {};
    for (const evt of teamEvents) {
      by_type[evt.type] = (by_type[evt.type] ?? 0) + 1;
    }

    return {
      total_events: teamEvents.length,
      by_type
    };
  }

  // ============= PRIVATE HELPERS =============

  private _pruneExpiredMessages(): void {
    const now = Date.now();
    this.messages = this.messages.filter((msg) => {
      if (!msg.ttl_ms) return true; // Keep messages without TTL
      return now - msg.timestamp <= msg.ttl_ms;
    });
  }
}
