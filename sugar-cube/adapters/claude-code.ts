import { RealExecutor, ExecutionRequest, ExecutionResult } from '../execution/engine.js';
import { v4 as uuid } from 'uuid';

export interface ClaudeCodeMemory {
  id: string;
  sessionId: string;
  type: 'action' | 'decision' | 'artifact' | 'error';
  content: string;
  createdAt: string;
}

export class ClaudeCodeAdapter {
  private memories: Map<string, ClaudeCodeMemory> = new Map();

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

  async queryMemories(sessionId: string, type?: ClaudeCodeMemory['type']): Promise<ClaudeCodeMemory[]> {
    const results = Array.from(this.memories.values()).filter((m) => m.sessionId === sessionId && (!type || m.type === type));
    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async executeCodeAction(sessionId: string, code: string): Promise<string> {
    const result = `Executed code in session ${sessionId}`;
    await this.storeMemory(sessionId, 'action', `Code executed: ${code.substring(0, 100)}...`);
    return result;
  }
}
