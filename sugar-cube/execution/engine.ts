/**
 * Real Execution Engine
 * 
 * Executes actual logic, not simulations.
 * Every execution MUST produce a traceable result.
 * State transitions are enforced, not assumed.
 */

import { v4 as uuid } from 'uuid';
import { ExecutionStep, ExecutionTrace } from './mock-detection.js';

export type TaskState = 'pending' | 'running' | 'succeeded' | 'failed';

export interface ExecutionResult {
  success: boolean;
  output: unknown;
  error: Error | null;
  trace: ExecutionTrace;
  state: TaskState;
  executedAt: number;
}

export interface ExecutionRequest {
  taskId: string;
  agentId: string;
  input: unknown;
  context?: Record<string, unknown>;
}

export interface ToolCall {
  toolName: string;
  args: unknown;
  result?: unknown;
  error?: string;
}

export abstract class RealExecutor {
  protected taskId: string;
  protected agentId: string;
  protected trace: ExecutionTrace;
  protected state: TaskState = 'pending';
  protected stateHistory: Array<{ from: TaskState; to: TaskState; timestamp: number }> = [];

  constructor(taskId: string, agentId: string) {
    this.taskId = taskId;
    this.agentId = agentId;
    this.trace = {
      agentId,
      taskId,
      startTime: Date.now(),
      steps: [],
      totalDuration: 0,
      stateTransitions: [],
    };
  }

  /**
   * Enforce state transition with validation
   */
  protected transitionState(newState: TaskState): void {
    const validTransitions: Record<TaskState, TaskState[]> = {
      pending: ['running', 'failed'],
      running: ['succeeded', 'failed'],
      succeeded: [],
      failed: [],
    };

    if (!validTransitions[this.state].includes(newState)) {
      throw new Error(`Invalid state transition: ${this.state} -> ${newState}`);
    }

    const now = Date.now();
    this.trace.stateTransitions.push({
      from: this.state,
      to: newState,
      timestamp: now,
    });

    this.stateHistory.push({
      from: this.state,
      to: newState,
      timestamp: now,
    });

    this.state = newState;
  }

  /**
   * Record an execution step with all details
   */
  protected recordStep(
    action: string,
    input: unknown,
    output: unknown,
    success: boolean,
    duration: number,
    error?: string,
  ): ExecutionStep {
    const step: ExecutionStep = {
      id: uuid(),
      timestamp: Date.now(),
      action,
      input,
      output,
      success,
      duration,
      error,
    };

    this.trace.steps.push(step);
    return step;
  }

  /**
   * Finalize trace with timing information
   */
  protected finalizeTrace(): void {
    this.trace.endTime = Date.now();
    this.trace.totalDuration = this.trace.endTime - this.trace.startTime;
  }

  /**
   * Execute actual work (to be implemented by subclasses)
   */
  abstract execute(request: ExecutionRequest): Promise<ExecutionResult>;

  /**
   * Get current execution trace
   */
  public getTrace(): ExecutionTrace {
    return this.trace;
  }

  /**
   * Get current state
   */
  public getState(): TaskState {
    return this.state;
  }
}

/**
 * Default real executor for AI model calls
 */
export class AIModelExecutor extends RealExecutor {
  private modelProvider: (prompt: string, options?: unknown) => Promise<string>;

  constructor(
    taskId: string,
    agentId: string,
    modelProvider: (prompt: string, options?: unknown) => Promise<string>,
  ) {
    super(taskId, agentId);
    this.modelProvider = modelProvider;
  }

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    try {
      this.transitionState('running');

      const prompt = String(request.input ?? '');
      const stepStart = Date.now();

      // Call actual AI model
      this.recordStep('model_init', { model: 'ai_model' }, null, true, 0);

      let modelOutput: string;
      try {
        modelOutput = await this.modelProvider(prompt, request.context);
      } catch (err) {
        this.recordStep(
          'model_call',
          { prompt, context: request.context },
          null,
          false,
          Date.now() - stepStart,
          String(err),
        );
        throw err;
      }

      const stepDuration = Date.now() - stepStart;
      this.recordStep(
        'model_call',
        { prompt, context: request.context },
        { modelOutput, tokensGenerated: modelOutput.length },
        true,
        stepDuration,
      );

      this.transitionState('succeeded');
      this.finalizeTrace();

      return {
        success: true,
        output: modelOutput,
        error: null,
        trace: this.trace,
        state: this.state,
        executedAt: Date.now(),
      };
    } catch (err) {
      this.transitionState('failed');
      this.finalizeTrace();

      return {
        success: false,
        output: null,
        error: err instanceof Error ? err : new Error(String(err)),
        trace: this.trace,
        state: this.state,
        executedAt: Date.now(),
      };
    }
  }
}

/**
 * Executor for file I/O operations
 */
export class FileIOExecutor extends RealExecutor {
  private fs: typeof import('node:fs/promises');

  constructor(taskId: string, agentId: string, fs: typeof import('node:fs/promises')) {
    super(taskId, agentId);
    this.fs = fs;
  }

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    try {
      this.transitionState('running');

      const { operation, filePath, content } = request.input as {
        operation: 'read' | 'write';
        filePath: string;
        content?: string;
      };

      let result: unknown;

      if (operation === 'read') {
        const stepStart = Date.now();
        const fileContent = await this.fs.readFile(filePath, 'utf-8');
        const stepDuration = Date.now() - stepStart;

        this.recordStep('file_read', { filePath }, { size: fileContent.length }, true, stepDuration);
        result = fileContent;
      } else if (operation === 'write') {
        const stepStart = Date.now();
        await this.fs.writeFile(filePath, content ?? '', 'utf-8');
        const stepDuration = Date.now() - stepStart;

        this.recordStep('file_write', { filePath, size: (content ?? '').length }, { written: true }, true, stepDuration);
        result = { written: true, filePath };
      } else {
        throw new Error(`Unknown operation: ${operation}`);
      }

      this.transitionState('succeeded');
      this.finalizeTrace();

      return {
        success: true,
        output: result,
        error: null,
        trace: this.trace,
        state: this.state,
        executedAt: Date.now(),
      };
    } catch (err) {
      this.transitionState('failed');
      this.finalizeTrace();

      return {
        success: false,
        output: null,
        error: err instanceof Error ? err : new Error(String(err)),
        trace: this.trace,
        state: this.state,
        executedAt: Date.now(),
      };
    }
  }
}

/**
 * Executor for tool/function calls
 */
export class ToolExecutor extends RealExecutor {
  private toolRegistry: Map<string, (...args: unknown[]) => Promise<unknown>>;

  constructor(taskId: string, agentId: string) {
    super(taskId, agentId);
    this.toolRegistry = new Map();
  }

  registerTool(name: string, fn: (...args: unknown[]) => Promise<unknown>): void {
    this.toolRegistry.set(name, fn);
  }

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    try {
      this.transitionState('running');

      const { toolName, args } = request.input as { toolName: string; args: unknown };

      const tool = this.toolRegistry.get(toolName);
      if (!tool) {
        throw new Error(`Tool not registered: ${toolName}`);
      }

      const stepStart = Date.now();
      const toolResult = await tool(...(Array.isArray(args) ? args : [args]));
      const stepDuration = Date.now() - stepStart;

      this.recordStep('tool_call', { toolName, args }, { result: toolResult }, true, stepDuration);

      this.transitionState('succeeded');
      this.finalizeTrace();

      return {
        success: true,
        output: toolResult,
        error: null,
        trace: this.trace,
        state: this.state,
        executedAt: Date.now(),
      };
    } catch (err) {
      this.transitionState('failed');
      this.finalizeTrace();

      return {
        success: false,
        output: null,
        error: err instanceof Error ? err : new Error(String(err)),
        trace: this.trace,
        state: this.state,
        executedAt: Date.now(),
      };
    }
  }
}
