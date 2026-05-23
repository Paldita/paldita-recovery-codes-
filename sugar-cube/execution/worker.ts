/**
 * Real Agent Worker
 * 
 * - Enforces strict state machine
 * - Uses real execution engine
 * - Validates through MockDetectionEngine before success
 * - NO fake completions allowed
 */

import { v4 as uuid } from 'uuid';
import { MockDetectionEngine, ExecutionTrace } from './mock-detection.js';
import { RealExecutor, ExecutionRequest, ExecutionResult, TaskState } from './engine.js';

export interface WorkerTask {
  id: string;
  agentId: string;
  description: string;
  input: unknown;
  executor: RealExecutor;
  context?: Record<string, unknown>;
}

export interface WorkerResult {
  taskId: string;
  agentId: string;
  state: TaskState;
  success: boolean;
  output: unknown;
  error: Error | null;
  trace: ExecutionTrace;
  executedAt: number;
  mockAnalysis: {
    isMock: boolean;
    patterns: string[];
    diagnostics: Record<string, unknown>;
  };
  report: {
    summary: string;
    mockProbability: number;
    recommendations: string[];
  };
}

export class RealAgentWorker {
  private taskId: string;
  private agentId: string;
  private state: TaskState = 'pending';
  private stateTransitions: Array<{ from: TaskState; to: TaskState; timestamp: number }> = [];

  constructor(taskId?: string, agentId?: string) {
    this.taskId = taskId || uuid();
    this.agentId = agentId || uuid();
  }

  /**
   * Strict state transition with validation
   */
  private transitionState(newState: TaskState): void {
    const validTransitions: Record<TaskState, TaskState[]> = {
      pending: ['running', 'failed'],
      running: ['succeeded', 'failed'],
      succeeded: [],
      failed: [],
    };

    if (!validTransitions[this.state].includes(newState)) {
      throw new Error(`Invalid state transition: ${this.state} -> ${newState}`);
    }

    this.stateTransitions.push({
      from: this.state,
      to: newState,
      timestamp: Date.now(),
    });

    this.state = newState;
  }

  /**
   * Execute task with real executor and strict validation
   */
  async execute(task: WorkerTask): Promise<WorkerResult> {
    try {
      // Task starts as pending, transition to running
      this.transitionState('running');

      // Execute actual work
      const executionRequest: ExecutionRequest = {
        taskId: this.taskId,
        agentId: this.agentId,
        input: task.input,
        context: task.context,
      };

      const executionResult = await task.executor.execute(executionRequest);
      const trace = task.executor.getTrace();

      // CRITICAL: Validate execution is NOT mock
      const mockAnalysis = MockDetectionEngine.analyze(trace);
      const validationResult = MockDetectionEngine.validateExecution(trace);
      const report = MockDetectionEngine.generateReport(trace);

      let finalState: TaskState = 'failed';
      let success = false;

      if (executionResult.success && validationResult.valid && !mockAnalysis.isMock) {
        // Only mark as succeeded if execution was REAL
        this.transitionState('succeeded');
        finalState = 'succeeded';
        success = true;
      } else {
        // Force fail if execution was fake or invalid
        this.transitionState('failed');
        finalState = 'failed';
        success = false;
      }

      const result: WorkerResult = {
        taskId: this.taskId,
        agentId: this.agentId,
        state: finalState,
        success,
        output: success ? executionResult.output : null,
        error: !success ? (executionResult.error || new Error(validationResult.reason)) : null,
        trace,
        executedAt: Date.now(),
        mockAnalysis: {
          isMock: mockAnalysis.isMock,
          patterns: mockAnalysis.patterns,
          diagnostics: mockAnalysis.diagnostics,
        },
        report,
      };

      return result;
    } catch (err) {
      this.transitionState('failed');

      return {
        taskId: this.taskId,
        agentId: this.agentId,
        state: 'failed',
        success: false,
        output: null,
        error: err instanceof Error ? err : new Error(String(err)),
        trace: {
          agentId: this.agentId,
          taskId: this.taskId,
          startTime: Date.now(),
          steps: [],
          totalDuration: 0,
          stateTransitions: this.stateTransitions,
        },
        executedAt: Date.now(),
        mockAnalysis: {
          isMock: true,
          patterns: ['WORKER_EXCEPTION'],
          diagnostics: { error: String(err) },
        },
        report: {
          summary: 'Worker execution failed with exception',
          mockProbability: 0.99,
          recommendations: ['Check executor implementation for errors'],
        },
      };
    }
  }

  /**
   * Get current state
   */
  getState(): TaskState {
    return this.state;
  }

  /**
   * Get state transition history
   */
  getStateHistory(): Array<{ from: TaskState; to: TaskState; timestamp: number }> {
    return [...this.stateTransitions];
  }

  /**
   * Get IDs
   */
  getIds(): { taskId: string; agentId: string } {
    return { taskId: this.taskId, agentId: this.agentId };
  }
}

/**
 * Worker pool for concurrent task execution with state enforcement
 */
export class WorkerPool {
  private workers: Map<string, RealAgentWorker> = new Map();
  private results: Map<string, WorkerResult> = new Map();
  private maxConcurrent: number;
  private activeCount: number = 0;

  constructor(maxConcurrent: number = 5) {
    this.maxConcurrent = maxConcurrent;
  }

  async executeTask(task: WorkerTask): Promise<WorkerResult> {
    // Wait for available slot
    while (this.activeCount >= this.maxConcurrent) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    this.activeCount++;

    try {
      const worker = new RealAgentWorker(task.id, task.agentId);
      this.workers.set(task.id, worker);

      const result = await worker.execute(task);
      this.results.set(task.id, result);

      return result;
    } finally {
      this.activeCount--;
    }
  }

  async executeTasks(tasks: WorkerTask[]): Promise<WorkerResult[]> {
    const promises = tasks.map((task) => this.executeTask(task));
    return Promise.all(promises);
  }

  getResult(taskId: string): WorkerResult | undefined {
    return this.results.get(taskId);
  }

  getAllResults(): WorkerResult[] {
    return Array.from(this.results.values());
  }

  getSuccessfulResults(): WorkerResult[] {
    return Array.from(this.results.values()).filter((r) => r.success);
  }

  getFailedResults(): WorkerResult[] {
    return Array.from(this.results.values()).filter((r) => !r.success);
  }
}
