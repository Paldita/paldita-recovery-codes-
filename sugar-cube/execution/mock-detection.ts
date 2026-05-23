/**
 * Mock Detection Engine
 * 
 * Prevents false-positive success reporting by detecting and blocking
 * simulated/fake execution patterns that bypass real logic.
 * 
 * RULES:
 * - Instant completion (< 10ms) = MOCK
 * - No execution trace = MOCK
 * - Success without output = MOCK
 * - No tool calls when needed = MOCK
 * - State jump without running = MOCK
 */

export enum MockPatternType {
  INSTANT_COMPLETION = 'INSTANT_COMPLETION',
  NO_TRACE_STEPS = 'NO_TRACE_STEPS',
  SILENT_SUCCESS = 'SILENT_SUCCESS',
  NO_TOOL_CALL = 'NO_TOOL_CALL',
  STATE_JUMP = 'STATE_JUMP',
  FAKE_OUTPUT = 'FAKE_OUTPUT',
  TIMEOUT_BYPASS = 'TIMEOUT_BYPASS',
}

export interface ExecutionStep {
  id: string;
  timestamp: number;
  action: string;
  input?: unknown;
  output?: unknown;
  success: boolean;
  duration: number;
  error?: string;
}

export interface ExecutionTrace {
  agentId: string;
  taskId: string;
  startTime: number;
  endTime?: number;
  steps: ExecutionStep[];
  totalDuration: number;
  stateTransitions: Array<{ from: string; to: string; timestamp: number }>;
}

export interface MockDetectionResult {
  isMock: boolean;
  patterns: MockPatternType[];
  diagnostics: Record<string, unknown>;
  failureReason?: string;
}

export class MockDetectionEngine {
  private static readonly MIN_EXECUTION_TIME_MS = 10;
  private static readonly MIN_TRACE_STEPS = 1;

  /**
   * Analyze execution trace and detect mock patterns
   */
  public static analyze(trace: ExecutionTrace): MockDetectionResult {
    const patterns: MockPatternType[] = [];
    const diagnostics: Record<string, unknown> = {};

    // Rule 1: Instant completion detection
    const totalDuration = trace.totalDuration || (trace.endTime ?? Date.now()) - trace.startTime;
    if (totalDuration < this.MIN_EXECUTION_TIME_MS) {
      patterns.push(MockPatternType.INSTANT_COMPLETION);
      diagnostics.instantCompletionMs = totalDuration;
    }

    // Rule 2: No execution trace steps
    if (!Array.isArray(trace.steps) || trace.steps.length < this.MIN_TRACE_STEPS) {
      patterns.push(MockPatternType.NO_TRACE_STEPS);
      diagnostics.traceStepCount = trace.steps?.length ?? 0;
    }

    // Rule 3: Empty/null output with success
    const hasAnyOutput = trace.steps.some((step) => step.output !== null && step.output !== undefined && step.output !== '');
    if (!hasAnyOutput && patterns.length === 0) {
      patterns.push(MockPatternType.SILENT_SUCCESS);
      diagnostics.hasOutput = false;
    }

    // Rule 4: No state transitions (suggests static completion)
    if (!Array.isArray(trace.stateTransitions) || trace.stateTransitions.length < 2) {
      patterns.push(MockPatternType.STATE_JUMP);
      diagnostics.stateTransitionCount = trace.stateTransitions?.length ?? 0;
    }

    // Rule 5: Detect fake output (placeholder strings)
    const fakeOutputPatterns = [
      /No successful agent results/i,
      /Not implemented/i,
      /TODO|FIXME/i,
      /placeholder|mock|fake/i,
      /^pending$/i,
    ];
    const hasPlaceholderOutput = trace.steps.some((step) => {
      const output = String(step.output ?? '');
      return fakeOutputPatterns.some((pattern) => pattern.test(output));
    });
    if (hasPlaceholderOutput) {
      patterns.push(MockPatternType.FAKE_OUTPUT);
      diagnostics.fakeOutputDetected = true;
    }

    // Rule 6: All steps succeeded with no actual execution details
    const allStepsMinimal = trace.steps.every((step) => !step.error && step.duration === 0);
    if (allStepsMinimal && trace.steps.length === 1) {
      patterns.push(MockPatternType.NO_TOOL_CALL);
      diagnostics.allStepsMinimal = true;
    }

    const isMock = patterns.length > 0;
    const failureReason = isMock
      ? `Mock execution detected: ${patterns.join(', ')}. Diagnostics: ${JSON.stringify(diagnostics)}`
      : undefined;

    return {
      isMock,
      patterns,
      diagnostics,
      failureReason,
    };
  }

  /**
   * Validate that a task execution is NOT mock before marking it successful
   */
  public static validateExecution(trace: ExecutionTrace): { valid: boolean; reason?: string } {
    const analysis = this.analyze(trace);

    if (analysis.isMock) {
      return {
        valid: false,
        reason: analysis.failureReason,
      };
    }

    // Additional validation: must have at least one successful step
    const hasSuccessfulStep = trace.steps.some((step) => step.success);
    if (!hasSuccessfulStep) {
      return {
        valid: false,
        reason: 'No successful execution steps found',
      };
    }

    // Must have reasonable timing (not instant, not infinite)
    if (trace.totalDuration <= 0 || trace.totalDuration > 24 * 60 * 60 * 1000) {
      return {
        valid: false,
        reason: `Invalid duration: ${trace.totalDuration}ms`,
      };
    }

    return { valid: true };
  }

  /**
   * Generate detailed diagnostic report
   */
  public static generateReport(trace: ExecutionTrace): {
    summary: string;
    mockProbability: number;
    recommendations: string[];
  } {
    const analysis = this.analyze(trace);

    let mockProbability = 0;
    if (analysis.patterns.length === 0) {
      mockProbability = 0;
    } else if (analysis.patterns.length <= 2) {
      mockProbability = 0.3 * analysis.patterns.length;
    } else {
      mockProbability = Math.min(0.99, 0.5 + 0.1 * (analysis.patterns.length - 2));
    }

    const recommendations: string[] = [];

    if (analysis.patterns.includes(MockPatternType.INSTANT_COMPLETION)) {
      recommendations.push('Execution completed too quickly. Check if actual work was performed.');
    }

    if (analysis.patterns.includes(MockPatternType.NO_TRACE_STEPS)) {
      recommendations.push('No execution trace steps recorded. Ensure execution engine logs each step.');
    }

    if (analysis.patterns.includes(MockPatternType.SILENT_SUCCESS)) {
      recommendations.push('Success reported but no output produced. Verify execution produced actual output.');
    }

    if (analysis.patterns.includes(MockPatternType.STATE_JUMP)) {
      recommendations.push(
        'Task state skipped intermediate transitions. Ensure proper state machine enforcement.',
      );
    }

    if (analysis.patterns.includes(MockPatternType.FAKE_OUTPUT)) {
      recommendations.push('Output contains placeholder text. Check if real execution output was captured.');
    }

    if (analysis.patterns.includes(MockPatternType.NO_TOOL_CALL)) {
      recommendations.push('No tool or function calls detected. Verify agent actually invoked required tools.');
    }

    return {
      summary: analysis.isMock ? `MOCK DETECTED: ${analysis.failureReason}` : 'Execution appears genuine',
      mockProbability,
      recommendations,
    };
  }
}
