// filepath: src/memory/signals/processor.ts
import type { Signal, SignalType, Context } from '../types.js';

interface SignalRule {
  type: SignalType;
  handler: (signal: Signal, ctx: Context) => SignalAction;
}

interface SignalAction {
  type: 'update_context' | 'store_memory' | 'emit_signal' | 'none';
  payload?: unknown;
}

/**
 * SignalProcessor - Rule engine for signal processing
 * Applies transformations based on signal type
 */
export class SignalProcessor {
  private rules: Map<SignalType, SignalRule> = new Map();
  private contextUpdates: Map<string, unknown> = new Map();

  constructor() {
    this.registerDefaultRules();
  }

  private registerDefaultRules(): void {
    // correction_event - update context with correction
    this.registerRule({
      type: 'correction_event',
      handler: (signal, ctx) => ({
        type: 'update_context',
        payload: signal.payload
      })
    });

    // procedure_learned - store the procedure
    this.registerRule({
      type: 'procedure_learned',
      handler: (signal, ctx) => ({
        type: 'store_memory',
        payload: signal.payload
      })
    });

    // failure_pattern_detected - apply penalty to future decisions
    this.registerRule({
      type: 'failure_pattern_detected',
      handler: (signal, ctx) => ({
        type: 'update_context',
        payload: { 
          failurePenalty: true,
          pattern: signal.payload
        }
      })
    });

    // memory_stored - just acknowledge
    this.registerRule({
      type: 'memory_stored',
      handler: () => ({ type: 'none' })
    });

    // context_updated - merge updates
    this.registerRule({
      type: 'context_updated',
      handler: (signal, ctx) => ({
        type: 'update_context',
        payload: signal.payload
      })
    });
  }

  registerRule(rule: SignalRule): void {
    this.rules.set(rule.type, rule);
  }

  process(signal: Signal, ctx: Context): SignalAction {
    const rule = this.rules.get(signal.type);
    
    if (!rule) {
      return { type: 'none' };
    }

    const action = rule.handler(signal, ctx);

    // Apply context updates
    if (action.type === 'update_context' && action.payload) {
      const existing = this.contextUpdates.get(ctx.requestId) as Record<string, unknown> | undefined;
      this.contextUpdates.set(ctx.requestId, {
        ...(existing || {}),
        ...(action.payload as object)
      });
    }

    return action;
  }

  processBatch(signals: Signal[], ctx: Context): SignalAction[] {
    return signals.map(s => this.process(s, ctx));
  }

  getContextUpdates(requestId: string): unknown {
    return this.contextUpdates.get(requestId) || {};
  }

  clearContextUpdates(requestId: string): void {
    this.contextUpdates.delete(requestId);
  }
}