// filepath: src/memory/feedback.ts
import type { Signal, Context } from '../memory/types.js';
import { SignalBus } from './signals/bus.js';
import { MemoryRouter } from './core/router.js';

/**
 * FeedbackAnalyzer - Analyzes LLM output and generates signals
 * Part of the feedback loop that sends back to MemoryRouter
 */
export class FeedbackAnalyzer {
  private signalBus: SignalBus;
  private failureThreshold = 0.3;

  constructor(signalBus: SignalBus) {
    this.signalBus = signalBus;
  }

  /**
   * Analyze output and generate appropriate signals
   */
  analyze(params: {
    output: string;
    plan: string;
    success: boolean;
    ctx: Context;
  }): Signal[] {
    const signals: Signal[] = [];

    // Generate correction signal if needed
    if (!params.success) {
      signals.push(this.createSignal('correction_event', {
        plan: params.plan,
        output: params.output,
        requestId: params.ctx.requestId
      }, 'high'));
    }

    // Detect if a procedure was learned
    if (this.detectProcedureLearned(params.output)) {
      signals.push(this.createSignal('procedure_learned', {
        procedure: this.extractProcedure(params.output),
        context: params.plan
      }, 'medium'));
    }

    // Check for failure patterns
    if (this.isErrorOutput(params.output)) {
      signals.push(this.createSignal('failure_pattern_detected', {
        error: this.extractError(params.output),
        context: params.plan,
        frequency: 1
      }, 'high'));
    }

    // Emit all signals through the bus
    for (const signal of signals) {
      this.signalBus.emit(signal);
    }

    return signals;
  }

  /**
   * Create a structured signal
   */
  private createSignal(
    type: Signal['type'],
    payload: unknown,
    priority: Signal['priority']
  ): Signal {
    return {
      id: `signal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      payload,
      source: 'feedback_analyzer',
      timestamp: Date.now(),
      priority
    };
  }

  /**
   * Detect if output indicates a learned procedure
   */
  private detectProcedureLearned(output: string): boolean {
    const indicators = [
      'step',
      'procedure',
      'workflow',
      'process',
      'method',
      'approach'
    ];
    
    const lower = output.toLowerCase();
    return indicators.some(ind => lower.includes(ind));
  }

  /**
   * Extract procedure name from output
   */
  private extractProcedure(output: string): string {
    // Simple extraction - look for numbered steps or "to X"
    const match = output.match(/to\s+([a-zA-Z]+)/i);
    return match ? match[1] : 'unknown_procedure';
  }

  /**
   * Check if output is an error
   */
  private isErrorOutput(output: string): boolean {
    const errorIndicators = [
      'error',
      'failed',
      'exception',
      'cannot',
      'unable',
      'invalid'
    ];
    
    const lower = output.toLowerCase();
    return errorIndicators.some(ind => lower.includes(ind));
  }

  /**
   * Extract error message from output
   */
  private extractError(output: string): string {
    // Extract first error-like phrase
    const match = output.match(/(error|failed|exception):\s*(.+)/i);
    return match ? match[2].slice(0, 100) : output.slice(0, 100);
  }

  /**
   * Set failure threshold for success detection
   */
  setFailureThreshold(threshold: number): void {
    this.failureThreshold = threshold;
  }
}

/**
 * FeedbackLoop - Connects output back to memory system
 */
export class FeedbackLoop {
  private analyzer: FeedbackAnalyzer;
  private router: MemoryRouter;

  constructor(signalBus: SignalBus, router: MemoryRouter) {
    this.analyzer = new FeedbackAnalyzer(signalBus);
    this.router = router;
  }

  /**
   * Process feedback - analyze output and update memory
   */
  async process(params: {
    output: string;
    plan: string;
    success: boolean;
    requestId: string;
  }): Promise<void> {
    const ctx: Context = {
      requestId: params.requestId,
      timestamp: Date.now()
    };

    // Analyze and generate signals
    const signals = this.analyzer.analyze({
      output: params.output,
      plan: params.plan,
      success: params.success,
      ctx
    });

    // Store the feedback in memory
    await this.router.store({
      input: params.plan,
      output: params.output
    }, ctx);

    // Log signal count
    console.log(`FeedbackLoop: Generated ${signals.length} signals`);
  }
}