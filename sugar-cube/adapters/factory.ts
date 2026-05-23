/**
 * Adapter Factory - Instantiates and wires all external adapters
 */

import type { Pool } from 'pg';
import { OpenClawIntegration } from './openclaw.js';
import { PaperclipIssueManager } from './paperclip.js';
import { RufloTaskCoordinator } from './ruflo.js';
import { ClaudeCodeAdapter } from './claude-code.js';
import { LangChainAdapter } from './langchain.js';
import { LangGraphPlanner } from './langgraph.js';
import type { MemoryManager } from '../memory/index.js';

export interface AdapterRegistry {
  openclaw: OpenClawIntegration;
  paperclip: PaperclipIssueManager;
  ruflo: RufloTaskCoordinator;
  claudeCode: ClaudeCodeAdapter;
  langchain?: LangChainAdapter;
  langgraph?: LangGraphPlanner;
}

export class AdapterFactory {
  /**
   * Create all adapter instances with dependency injection
   */
  static createRegistry(memoryManager: MemoryManager, pool?: Pool, baseDir?: string): AdapterRegistry {
    const registry: AdapterRegistry = {
      openclaw: new OpenClawIntegration(memoryManager, baseDir),
      paperclip: new PaperclipIssueManager(baseDir),
      ruflo: new RufloTaskCoordinator(),
      claudeCode: new ClaudeCodeAdapter(),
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

    return registry;
  }

  /**
   * Initialize all adapters (load resources, connect dependencies, etc.)
   */
  static async initializeRegistry(registry: AdapterRegistry): Promise<void> {
    // OpenClaw: discover and cache memory files
    try {
      await registry.openclaw.discoverMemoryFiles();
    } catch (err: any) {
      console.warn('Failed to initialize OpenClaw adapter:', err?.message ?? err);
    }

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
