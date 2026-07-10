/**
 * Universal Tool Adapter Framework - Integrated from Legacy
 * 
 * Provides unified interface for integrating with external tools:
 * - Static analysis tools (Ghidra, Radare2)
 * - Security scanning (YARA, OTX)
 * - Game engine tools (Godot)
 * - Custom tool adapters
 * 
 * Each adapter follows the ToolAdapter interface for consistent execution.
 */

export interface ToolExecutionRequest {
  toolName: string;
  command?: string;
  rule?: string;
  query?: string;
  payload?: Record<string, unknown>;
  timeout?: number;
  retries?: number;
}

export interface ToolExecutionResponse {
  success: boolean;
  toolName: string;
  data?: unknown;
  error?: string;
  metadata?: {
    duration: number;
    retryCount: number;
    timestamp: Date;
  };
}

export interface ToolAdapter {
  name: string;
  version?: string;
  initialize?(): Promise<void>;
  execute(request: ToolExecutionRequest): Promise<ToolExecutionResponse>;
  validate?(input: unknown): boolean;
  shutdown?(): Promise<void>;
}

/**
 * Central registry for all tool adapters
 */
export class ToolAdapterRegistry {
  private adapters: Map<string, ToolAdapter> = new Map();
  private initialized: Map<string, boolean> = new Map();

  /**
   * Register a tool adapter
   */
  register(adapter: ToolAdapter): void {
    if (this.adapters.has(adapter.name)) {
      console.warn(`Adapter '${adapter.name}' already registered, overwriting`);
    }
    this.adapters.set(adapter.name, adapter);
    this.initialized.set(adapter.name, false);
  }

  /**
   * Get a registered adapter
   */
  get(toolName: string): ToolAdapter | undefined {
    return this.adapters.get(toolName);
  }

  /**
   * List all registered adapters
   */
  listAdapters(): string[] {
    return Array.from(this.adapters.keys());
  }

  /**
   * Initialize an adapter
   */
  async initialize(toolName: string): Promise<void> {
    const adapter = this.adapters.get(toolName);
    if (!adapter) {
      throw new Error(`Adapter '${toolName}' not found`);
    }

    if (this.initialized.get(toolName)) {
      return; // Already initialized
    }

    if (adapter.initialize) {
      await adapter.initialize();
    }
    this.initialized.set(toolName, true);
  }

  /**
   * Shutdown an adapter
   */
  async shutdown(toolName: string): Promise<void> {
    const adapter = this.adapters.get(toolName);
    if (!adapter) {
      throw new Error(`Adapter '${toolName}' not found`);
    }

    if (adapter.shutdown) {
      await adapter.shutdown();
    }
    this.initialized.set(toolName, false);
  }

  /**
   * Execute a tool request
   */
  async execute(request: ToolExecutionRequest): Promise<ToolExecutionResponse> {
    const adapter = this.adapters.get(request.toolName);
    if (!adapter) {
      return {
        success: false,
        toolName: request.toolName,
        error: `Adapter '${request.toolName}' not found`,
        metadata: { duration: 0, retryCount: 0, timestamp: new Date() },
      };
    }

    // Ensure adapter is initialized
    if (!this.initialized.get(request.toolName)) {
      await this.initialize(request.toolName);
    }

    // Execute with retry logic
    const retries = request.retries ?? 3;
    let lastError: Error | null = null;

    for (let i = 0; i < retries; i++) {
      try {
        const startTime = Date.now();
        const response = await this.executeWithTimeout(adapter, request);
        response.metadata = {
          ...response.metadata,
          duration: Date.now() - startTime,
          retryCount: i,
          timestamp: new Date(),
        };
        return response;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (i < retries - 1) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000));
        }
      }
    }

    return {
      success: false,
      toolName: request.toolName,
      error: lastError?.message || 'Execution failed',
      metadata: { duration: 0, retryCount: retries, timestamp: new Date() },
    };
  }

  /**
   * Execute with timeout
   */
  private executeWithTimeout(adapter: ToolAdapter, request: ToolExecutionRequest): Promise<ToolExecutionResponse> {
    const timeout = request.timeout ?? 30000; // 30 seconds default

    return Promise.race([
      adapter.execute(request),
      new Promise<ToolExecutionResponse>((_, reject) =>
        setTimeout(() => reject(new Error(`Execution timeout after ${timeout}ms`)), timeout)
      ),
    ]);
  }

  /**
   * Shutdown all adapters
   */
  async shutdownAll(): Promise<void> {
    for (const toolName of this.listAdapters()) {
      try {
        await this.shutdown(toolName);
      } catch (err) {
        console.warn(`Failed to shutdown adapter '${toolName}':`, err);
      }
    }
  }
}

// Global singleton registry
let globalRegistry: ToolAdapterRegistry | null = null;

/**
 * Get or create the global tool adapter registry
 */
export function getToolAdapterRegistry(): ToolAdapterRegistry {
  if (!globalRegistry) {
    globalRegistry = new ToolAdapterRegistry();
  }
  return globalRegistry;
}

/**
 * Reset the global registry (for testing)
 */
export function resetToolAdapterRegistry(): void {
  globalRegistry = null;
}
