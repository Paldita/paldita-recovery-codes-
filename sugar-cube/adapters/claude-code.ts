/**
 * Claude Code Adapter - CONSOLIDATED INTO SESSION MEMORY SYSTEM
 * 
 * This module provides backwards-compatible types for code execution memory.
 * All functionality has been integrated into the core session memory layer
 * in sugar-cube/memory/session-memory.ts
 * 
 * For code execution tracking, use: createSessionMemoryService()
 * with type 'code-action', 'code-decision', 'code-artifact', 'code-error'
 */

import { v4 as uuid } from 'uuid';

/**
 * @deprecated Code execution memories are now part of core session memory system
 * Use storeSessionMemory(sessionId, 'code-action', content) instead
 */
export interface ClaudeCodeMemory {
  id: string;
  sessionId: string;
  type: 'action' | 'decision' | 'artifact' | 'error';
  content: string;
  createdAt: string;
}

/**
 * @deprecated Use session memory system directly instead:
 * import { storeSessionMemory, querySessionMemory } from '../memory/index.js'
 */
export class ClaudeCodeAdapter {
  private memories: Map<string, ClaudeCodeMemory> = new Map();

  /**
   * Store code execution memory in session
   * @deprecated Use storeSessionMemory() from memory system
   */
  async storeMemory(sessionId: string, type: ClaudeCodeMemory['type'], content: string): Promise<ClaudeCodeMemory> {
    const memory: ClaudeCodeMemory = {
      id: uuid(),
      sessionId,
      type,
      content,
      createdAt: new Date().toISOString(),
    };
    this.memories.set(memory.id, memory);
    return memory;
  }

  /**
   * Query code execution memories
   * @deprecated Use querySessionMemory() from memory system
   */
  async queryMemories(sessionId: string, type?: ClaudeCodeMemory['type']): Promise<ClaudeCodeMemory[]> {
    const results = Array.from(this.memories.values()).filter(
      (m) => m.sessionId === sessionId && (!type || m.type === type),
    );
    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /**
   * Execute code with memory tracking
   * @deprecated Code execution is handled by execution engine, use session memory for tracking
   */
  async executeCodeAction(sessionId: string, code: string): Promise<string> {
    const result = `Executed code in session ${sessionId}`;
    await this.storeMemory(sessionId, 'action', `Code executed: ${code.substring(0, 100)}...`);
    return result;
  }
}

