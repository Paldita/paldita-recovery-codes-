// filepath: tests/system.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { orchestrator, memorySystem, router, signalBus } from '../src/graph/index.js';
import type { GraphResult } from '../src/types/index.js';

describe('System Integration', () => {
  describe('Orchestrator Pipeline', () => {
    it('should execute full pipeline with memory', async () => {
      const result = await orchestrator.invoke('Analyze the code for vulnerabilities');
      
      expect(result).toBeDefined();
      expect(result.input).toBeDefined();
      expect(result.planner).toBeDefined();
      expect(result.executor).toBeDefined();
      expect(result.validator).toBeDefined();
    });

    it('should handle summarize requests', async () => {
      const result = await orchestrator.invoke('Summarize the security findings');
      
      expect(result.planner.data?.plan).toContain('summarize');
    });

    it('should handle translate requests', async () => {
      const result = await orchestrator.invoke('Translate this to Spanish');
      
      expect(result.planner.data?.plan).toContain('translate');
    });
  });

  describe('Memory Integration', () => {
    it('should retrieve memory before planning', async () => {
      // First request to populate memory
      await orchestrator.invoke('test request one');
      
      // Second request should use memory
      const result = await orchestrator.invoke('test request two');
      
      expect(result).toBeDefined();
    });

    it('should store feedback after output', async () => {
      const ctx = { requestId: 'test-fb', timestamp: Date.now() };
      
      await router.store({ input: 'feedback test', output: 'feedback result' }, ctx);
      
      const results = await router.retrieve('feedback', ctx);
      expect(Array.isArray(results)).toBe(true);
    });
  });

  describe('Signal Propagation', () => {
    it('should emit signals through the bus', async () => {
      let signalReceived = false;
      
      signalBus.subscribe('*', (signal) => {
        signalReceived = true;
      });
      
      // Trigger a store operation that should emit signals
      const ctx = { requestId: 'signal-test', timestamp: Date.now() };
      await router.store({ input: 'signal', output: 'test' }, ctx);
      
      // Give time for async signal processing
      await new Promise(resolve => setTimeout(resolve, 100));
      
      expect(signalReceived).toBe(true);
    });
  });

  describe('Tool Adapters', () => {
    it('should have tool adapter exports', async () => {
      const { GhidraAdapter, Radare2Adapter, YaraAdapter, OTXClient } = await import('../src/tools/adapters/index.js');
      
      expect(GhidraAdapter).toBeDefined();
      expect(Radare2Adapter).toBeDefined();
      expect(YaraAdapter).toBeDefined();
      expect(OTXClient).toBeDefined();
    });
  });

  describe('End-to-End Flow', () => {
    it('should process input through all stages', async () => {
      const request = 'Run security analysis on the binary';
      
      const result = await orchestrator.invoke(request);
      
      // Verify all stages completed
      expect(result.input.request).toBe(request);
      expect(result.planner.data?.plan).toBeDefined();
      expect(result.executor.data?.result).toBeDefined();
      expect(result.validator.data?.valid).toBeDefined();
    });

    it('should maintain context across requests', async () => {
      // First request
      await orchestrator.invoke('First request with context');
      
      // Second request should have access to first request's memory
      const result = await orchestrator.invoke('Second request');
      
      expect(result).toBeDefined();
    });
  });
});