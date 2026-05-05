// filepath: src/memory/signals/bus.ts
import type { Signal, Context } from '../types.js';
import { SignalProcessor } from './processor.js';

/**
 * SignalBus - Central signal pipeline
 * No direct writes between layers - all go through bus
 */
export class SignalBus {
  private processor: SignalProcessor;
  private subscribers: Map<string, (signal: Signal) => void> = new Map();
  private signalHistory: Signal[] = [];
  private readonly maxHistory = 100;

  constructor() {
    this.processor = new SignalProcessor();
  }

  /**
   * Emit a signal through the bus
   */
  emit(signal: Signal): void {
    // Store in history
    this.signalHistory.unshift(signal);
    if (this.signalHistory.length > this.maxHistory) {
      this.signalHistory = this.signalHistory.slice(0, this.maxHistory);
    }

    // Process through rules
    const ctx: Context = {
      requestId: signal.id,
      timestamp: signal.timestamp
    };
    
    this.processor.process(signal, ctx);

    // Notify type-specific subscriber
    const typeCallback = this.subscribers.get(signal.type);
    if (typeCallback) {
      try {
        typeCallback(signal);
      } catch (error) {
        console.error(`Signal subscriber error:`, error);
      }
    }

    // Notify wildcard subscriber
    const wildcardCallback = this.subscribers.get('*');
    if (wildcardCallback) {
      try {
        wildcardCallback(signal);
      } catch (error) {
        console.error(`Signal wildcard subscriber error:`, error);
      }
    }
  }

  /**
   * Emit multiple signals
   */
  emitBatch(signals: Signal[]): void {
    for (const signal of signals) {
      this.emit(signal);
    }
  }

  /**
   * Subscribe to specific signal type
   */
  subscribe(type: string, callback: (signal: Signal) => void): () => void {
    const existing = this.subscribers.get(type);
    if (existing) {
      // Chain with existing callback
      const original = existing;
      this.subscribers.set(type, (signal: Signal) => {
        original(signal);
        callback(signal);
      });
    } else {
      this.subscribers.set(type, callback);
    }

    // Return unsubscribe function
    return () => {
      this.subscribers.delete(type);
    };
  }

  /**
   * Get signal history
   */
  getHistory(limit?: number): Signal[] {
    return this.signalHistory.slice(0, limit || this.maxHistory);
  }

  /**
   * Get signals by type
   */
  getByType(type: string): Signal[] {
    return this.signalHistory.filter(s => s.type === type);
  }

  /**
   * Get processor for rule inspection
   */
  getProcessor(): SignalProcessor {
    return this.processor;
  }
}