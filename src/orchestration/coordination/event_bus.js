/**
 * Enhanced Event Bus & Coordination with Streaming Support
 *
 * Central event hub for orchestration lifecycle events,
 * task coordination messages, and failure propagation.
 * Supports streaming tool execution and auto-compact context compression.
 */
import { randomUUID } from "crypto";
export class EventBus {
    events = [];
    messages = [];
    listeners = new Map();
    maxEvents = 10000;
    // Streaming and compression features
    activeStreams = new Map();
    contextBuffers = new Map();
    compressionConfigs = new Map();
    constructor() {
        // Start background compression task
        this.startAutoCompression();
    }
    /**
     * Start streaming tool execution
     */
    startStreamingExecution(taskId, agentId, toolName) {
        const streamId = `stream-${randomUUID().slice(0, 8)}`;
        const stream = {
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
    addStreamChunk(streamId, type, data) {
        const stream = this.activeStreams.get(streamId);
        if (!stream)
            return;
        const chunk = {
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
    completeStreamingExecution(streamId, result, error) {
        const stream = this.activeStreams.get(streamId);
        if (!stream)
            return;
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
    getStreamingStatus(streamId) {
        return this.activeStreams.get(streamId) || null;
    }
    /**
     * Initialize context buffer for auto-compression
     */
    initializeContextBuffer(sessionId, config) {
        const buffer = {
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
    addToContextBuffer(sessionId, message, tokenCount) {
        const buffer = this.contextBuffers.get(sessionId);
        const config = this.compressionConfigs.get(sessionId);
        if (!buffer || !config)
            return;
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
    compressContextBuffer(sessionId) {
        const buffer = this.contextBuffers.get(sessionId);
        const config = this.compressionConfigs.get(sessionId);
        if (!buffer || !config)
            return;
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
    compressReactive(buffer) {
        // Remove messages older than 1 hour
        const cutoff = Date.now() - 3600000;
        buffer.messages = buffer.messages.filter(msg => msg.timestamp > cutoff);
        buffer.totalTokens = buffer.messages.reduce((sum, msg) => sum + msg.tokens, 0);
    }
    compressMicro(buffer) {
        // Merge similar consecutive messages
        const merged = [];
        let currentGroup = [];
        for (const msg of buffer.messages) {
            if (currentGroup.length === 0 ||
                this.areSimilarMessages(currentGroup[0], msg)) {
                currentGroup.push(msg);
            }
            else {
                if (currentGroup.length > 1) {
                    // Merge group into single message
                    merged.push(this.mergeMessageGroup(currentGroup));
                }
                else {
                    merged.push(currentGroup[0]);
                }
                currentGroup = [msg];
            }
        }
        // Handle last group
        if (currentGroup.length > 1) {
            merged.push(this.mergeMessageGroup(currentGroup));
        }
        else if (currentGroup.length === 1) {
            merged.push(currentGroup[0]);
        }
        buffer.messages = merged;
        buffer.totalTokens = merged.reduce((sum, msg) => sum + msg.tokens, 0);
    }
    compressTrimmed(buffer) {
        // Aggressive compression: keep only recent and important messages
        const recentCutoff = Date.now() - 1800000; // 30 minutes
        const importantMessages = buffer.messages.filter(msg => msg.timestamp > recentCutoff || this.isImportantMessage(msg));
        // Sort by importance and recency
        importantMessages.sort((a, b) => {
            const aScore = this.calculateMessageImportance(a);
            const bScore = this.calculateMessageImportance(b);
            return bScore - aScore;
        });
        // Keep top messages up to 50% of original token count
        const targetTokens = Math.floor(buffer.totalTokens * 0.5);
        let selectedTokens = 0;
        const selected = [];
        for (const msg of importantMessages) {
            if (selectedTokens + msg.tokens <= targetTokens) {
                selected.push(msg);
                selectedTokens += msg.tokens;
            }
        }
        buffer.messages = selected;
        buffer.totalTokens = selectedTokens;
    }
    areSimilarMessages(msg1, msg2) {
        // Simple similarity check - could be enhanced with embeddings
        const content1 = JSON.stringify(msg1.content).toLowerCase();
        const content2 = JSON.stringify(msg2.content).toLowerCase();
        const words1 = content1.split(/\s+/);
        const words2 = content2.split(/\s+/);
        const commonWords = words1.filter(word => words2.includes(word));
        return commonWords.length / Math.max(words1.length, words2.length) > 0.3;
    }
    mergeMessageGroup(group) {
        return {
            content: { merged: true, count: group.length, summary: 'Similar messages compressed' },
            tokens: Math.ceil(group.reduce((sum, msg) => sum + msg.tokens, 0) / group.length),
            timestamp: group[0].timestamp
        };
    }
    isImportantMessage(msg) {
        const content = JSON.stringify(msg.content).toLowerCase();
        return content.includes('error') || content.includes('failed') ||
            content.includes('important') || content.includes('critical');
    }
    calculateMessageImportance(msg) {
        let score = msg.timestamp / 1000; // Recency bias
        if (this.isImportantMessage(msg))
            score *= 2;
        if (msg.tokens > 100)
            score *= 1.5; // Longer messages are more important
        return score;
    }
    startAutoCompression() {
        setInterval(() => {
            for (const [sessionId, buffer] of this.contextBuffers) {
                const config = this.compressionConfigs.get(sessionId);
                if (config && buffer.totalTokens > config.threshold && !buffer.compressed) {
                    this.compressContextBuffer(sessionId);
                }
            }
        }, 300000); // Check every 5 minutes
    }
    // ... existing methods remain the same
    /**
     * Emit an orchestration event
     */
    emit(type, source_agent, team_id, data, severity = "info") {
        const event = {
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
                }
                catch (error) {
                    console.error(`Event listener error for ${type}:`, error);
                }
            }
        }
        return event;
    }
    /**
     * Subscribe to specific event types
     */
    on(type, handler) {
        if (!this.listeners.has(type)) {
            this.listeners.set(type, new Set());
        }
        this.listeners.get(type).add(handler);
        // Return unsubscribe function
        return () => {
            this.listeners.get(type)?.delete(handler);
        };
    }
    /**
     * Send a coordination message from one agent to another
     */
    sendMessage(from_agent, to_agent, type, payload, ttl_ms) {
        const message = {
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
    broadcastToTeam(from_agent, team_id, type, payload, ttl_ms) {
        const message = {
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
    getMessagesFor(agentId) {
        const now = Date.now();
        return this.messages.filter((msg) => {
            // Check if message is for this agent or broadcast to team
            const isDirectMessage = msg.to_agent === agentId;
            const isExpired = msg.ttl_ms && now - msg.timestamp > msg.ttl_ms;
            if (isExpired)
                return false;
            if (isDirectMessage)
                return true;
            return false;
        });
    }
    /**
     * Acknowledge a message (mark as read)
     */
    acknowledgeMessage(messageId) {
        const msg = this.messages.find((m) => m.id === messageId);
        if (msg) {
            // Mark acknowledged by removing (or could add an ack_time field)
            this.messages = this.messages.filter((m) => m.id !== messageId);
        }
    }
    /**
     * Get recent events
     */
    getEvents(type, teamId, limit = 100) {
        return this.events
            .filter((evt) => {
            if (type && evt.type !== type)
                return false;
            if (teamId && evt.team_id !== teamId)
                return false;
            return true;
        })
            .slice(-limit);
    }
    /**
     * Clear old events (for cleanup)
     */
    pruneEvents(olderThanMs = 3600000) {
        const cutoff = Date.now() - olderThanMs;
        const before = this.events.length;
        this.events = this.events.filter((evt) => evt.timestamp > cutoff);
        return before - this.events.length;
    }
    /**
     * Get event summary for a team
     */
    getTeamSummary(teamId) {
        const teamEvents = this.events.filter((evt) => evt.team_id === teamId);
        const by_type = {};
        for (const evt of teamEvents) {
            by_type[evt.type] = (by_type[evt.type] ?? 0) + 1;
        }
        return {
            total_events: teamEvents.length,
            by_type
        };
    }
    // ============= PRIVATE HELPERS =============
    _pruneExpiredMessages() {
        const now = Date.now();
        this.messages = this.messages.filter((msg) => {
            if (!msg.ttl_ms)
                return true; // Keep messages without TTL
            return now - msg.timestamp <= msg.ttl_ms;
        });
    }
}
//# sourceMappingURL=event_bus.js.map