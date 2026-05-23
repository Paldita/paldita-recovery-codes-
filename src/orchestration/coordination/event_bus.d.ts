/**
 * Enhanced Event Bus & Coordination with Streaming Support
 *
 * Central event hub for orchestration lifecycle events,
 * task coordination messages, and failure propagation.
 * Supports streaming tool execution and auto-compact context compression.
 */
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
    threshold: number;
    compressionRatio: number;
    lastCompressed: number;
}
export declare class EventBus {
    private events;
    private messages;
    private listeners;
    private readonly maxEvents;
    private activeStreams;
    private contextBuffers;
    private compressionConfigs;
    constructor();
    /**
     * Start streaming tool execution
     */
    startStreamingExecution(taskId: string, agentId: string, toolName: string): string;
    /**
     * Add chunk to streaming execution
     */
    addStreamChunk(streamId: string, type: StreamingChunk['type'], data: any): void;
    /**
     * Complete streaming execution
     */
    completeStreamingExecution(streamId: string, result?: any, error?: string): void;
    /**
     * Get streaming execution status
     */
    getStreamingStatus(streamId: string): StreamingExecution | null;
    /**
     * Initialize context buffer for auto-compression
     */
    initializeContextBuffer(sessionId: string, config: ContextCompression): void;
    /**
     * Add message to context buffer
     */
    addToContextBuffer(sessionId: string, message: any, tokenCount: number): void;
    /**
     * Compress context buffer using configured strategy
     */
    private compressContextBuffer;
    private compressReactive;
    private compressMicro;
    private compressTrimmed;
    private areSimilarMessages;
    private mergeMessageGroup;
    private isImportantMessage;
    private calculateMessageImportance;
    private startAutoCompression;
    /**
     * Emit an orchestration event
     */
    emit(type: OrchestrationEventType, source_agent: string, team_id: string, data: Record<string, unknown>, severity?: "info" | "warning" | "error" | "critical"): OrchestrationEvent;
    /**
     * Subscribe to specific event types
     */
    on(type: OrchestrationEventType, handler: (evt: OrchestrationEvent) => void): () => void;
    /**
     * Send a coordination message from one agent to another
     */
    sendMessage(from_agent: string, to_agent: string | null, type: CoordinationMessage["type"], payload: unknown, ttl_ms?: number): CoordinationMessage;
    /**
     * Broadcast a message to all agents in a team
     */
    broadcastToTeam(from_agent: string, team_id: string, type: CoordinationMessage["type"], payload: unknown, ttl_ms?: number): CoordinationMessage;
    /**
     * Get messages for an agent
     */
    getMessagesFor(agentId: string): CoordinationMessage[];
    /**
     * Acknowledge a message (mark as read)
     */
    acknowledgeMessage(messageId: string): void;
    /**
     * Get recent events
     */
    getEvents(type?: OrchestrationEventType, teamId?: string, limit?: number): OrchestrationEvent[];
    /**
     * Clear old events (for cleanup)
     */
    pruneEvents(olderThanMs?: number): number;
    /**
     * Get event summary for a team
     */
    getTeamSummary(teamId: string): {
        total_events: number;
        by_type: Record<string, number>;
    };
    private _pruneExpiredMessages;
}
//# sourceMappingURL=event_bus.d.ts.map