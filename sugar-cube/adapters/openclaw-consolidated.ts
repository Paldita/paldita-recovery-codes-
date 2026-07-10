/**
 * OpenClaw Integration Adapter - CONSOLIDATED INTO NATIVE MEMORY SYSTEM
 * 
 * This module provided file discovery and memory chunking for OpenClaw integration.
 * All functionality has been integrated into the core memory system in:
 *   sugar-cube/memory/index.ts (syncNativeMemory, queryNativeMemory)
 * 
 * For memory discovery and chunking, use:
 *   - syncNativeMemory(userId, projectId, extraPaths)
 *   - queryNativeMemory(userId, projectId, queryText)
 * 
 * @deprecated All features consolidated into core memory system
 */

import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * @deprecated Use native memory system instead
 */
export interface MemoryChunk {
  startLine: number;
  endLine: number;
  text: string;
  hash: string;
}

/**
 * @deprecated Use native memory system instead
 */
export interface MemoryFileEntry {
  path: string;
  absPath: string;
  mtimeMs: number;
  size: number;
  hash: string;
  kind: 'file' | 'dir';
}

/**
 * @deprecated Consolidated into sugar-cube/memory/index.ts
 * Use syncNativeMemory() for file discovery and chunking
 */
export class OpenClawIntegration {
  /**
   * Discover memory files - CONSOLIDATED
   * @deprecated Use syncNativeMemory(userId, projectId, extraPaths) instead
   */
  async discoverMemoryFiles(extraPaths?: string[]): Promise<Map<string, MemoryFileEntry>> {
    const result = new Map<string, MemoryFileEntry>();
    console.warn(
      'OpenClawIntegration.discoverMemoryFiles() is deprecated. Use syncNativeMemory() from memory/index.ts instead',
    );
    return result;
  }

  /**
   * Chunk markdown content - CONSOLIDATED
   * @deprecated Use chunkMarkdown() from memory/index.ts instead
   */
  chunkMarkdown(content: string, chunkSize = 512, overlapSize = 64): MemoryChunk[] {
    console.warn('OpenClawIntegration.chunkMarkdown() is deprecated. Use chunkMarkdown() from memory/index.ts instead');
    return [];
  }
}
