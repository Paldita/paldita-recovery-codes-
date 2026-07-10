/**
 * Adapter Factory - Instantiates and wires non-memory external adapters
 * Note: OpenClaw memory integration is now consolidated into core memory system
 */

import type { Pool } from 'pg';
import { PaperclipIssueManager } from './paperclip.js';
import { RufloTaskCoordinator } from './ruflo.js';
import { LangChainAdapter } from './langchain.js';
import { LangGraphPlanner } from './langgraph.js';
import { OpenClawIntegration } from './openclaw.js';
import { ClaudeCodeAdapter } from './claude-code.js';
import type { MemoryManager } from '../memory/index.js';

export interface AdapterRegistry {
  paperclip: PaperclipIssueManager;
  ruflo: RufloTaskCoordinator;
  langchain?: LangChainAdapter;
  langgraph?: LangGraphPlanner;
  openclaw?: OpenClawIntegration;
  claude?: ClaudeCodeAdapter;
}

export class AdapterFactory {
  /**
   * Create adapter instances with dependency injection
   * Accepts an optional MemoryManager as the first argument for adapters that
   * require memory integration (OpenClaw).
   */
  static createRegistry(memoryOrPool?: any, maybePool?: Pool, baseDir?: string): AdapterRegistry {
    // Signature compatibility: allow calls as (pool?, baseDir?) or (memoryManager, pool, baseDir)
    const memoryManager: MemoryManager | undefined = (memoryOrPool && typeof (memoryOrPool as any).retrieveMemory === 'function') ? memoryOrPool as MemoryManager : undefined;
    const pool: Pool | undefined = memoryManager ? maybePool : (memoryOrPool as Pool | undefined);

    const registry: AdapterRegistry = {
      paperclip: new PaperclipIssueManager(baseDir),
      ruflo: new RufloTaskCoordinator(),
    };

    // Optional adapters
    try {
      registry.langchain = new LangChainAdapter();
    } catch {
      // Optional adapter dependency is not installed.
    }
    try {
      registry.langgraph = new LangGraphPlanner();
    } catch {
      // Optional adapter dependency is not installed.
    }

    // OpenClaw: provide memoryManager when available
    try {
      if (memoryManager) {
        registry.openclaw = new OpenClawIntegration((memoryManager as any), baseDir);
      } else {
        // graceful fallback: create without memory manager (some unit-tests expect this)
        registry.openclaw = new OpenClawIntegration(({} as any), baseDir);
      }
    } catch (e) {
      // Ignore if OpenClaw integration isn't usable in this environment
    }

    // Claude adapter (backwards-compatible shim)
    try {
      registry.claude = new ClaudeCodeAdapter();
    } catch {
      // Optional
    }

    return registry;
  }

  /**
   * Initialize non-memory adapters
   * Memory initialization is handled separately in createMemorySystem()
   */
  static async initializeRegistry(registry: AdapterRegistry): Promise<void> {
    // Paperclip: ensure issue directory exists
    try {
      await registry.paperclip.listIssues();
    } catch (err: any) {
      console.warn('Failed to initialize Paperclip adapter:', err?.message ?? err);
    }

    // Other adapters have no initialization requirements
  }

  /**
   * Get a specific adapter by name
   */
  static getAdapter(registry: AdapterRegistry, name: keyof AdapterRegistry) {
    return registry[name];
  }
}
