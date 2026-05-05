// filepath: tests/memory.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createMemorySystem,
  Mem0,
  Hindsight,
  MemPalace,
  LangMem,
  Procedural,
  Episodic,
  FailurePattern,
  Abstraction,
  MemoryRegistry,
  MemoryRouter,
  SignalBus,
  SignalProcessor,
  FusionEngine,
  Reranker,
  ContextBuilder,
  FeedbackLoop
} from '../src/memory/index.js';
import type { Context, MemoryEntry, Signal } from '../src/memory/types.js';

describe('Memory System v3', () => {
  let memorySystem: ReturnType<typeof createMemorySystem>;
  let ctx: Context;

  beforeEach(() => {
    memorySystem = createMemorySystem();
    ctx = {
      requestId: `test-${Date.now()}`,
      timestamp: Date.now()
    };
  });

  describe('Memory Layers', () => {
    it('Mem0 should store recent input/output pairs', () => {
      const mem0 = new Mem0();
      const input = { input: 'test request', output: 'test response' };
      
      expect(mem0.shouldStore(input, ctx)).toBe(true);
      mem0.store(input, ctx);
      
      const results = mem0.retrieve('test', ctx);
      expect(results.length).toBeGreaterThan(0);
    });

    it('Hindsight should evaluate past decisions', () => {
      const hindsight = new Hindsight();
      const input = { 
        plan: 'execute tool X', 
        result: 'Tool X completed successfully with output data',
        success: true 
      };
      
      expect(hindsight.shouldStore(input, ctx)).toBe(true);
      hindsight.store(input, ctx);
      
      const results = hindsight.retrieve('tool', ctx);
      expect(results.length).toBeGreaterThan(0);
    });

    it('MemPalace should use spatial organization', () => {
      const palace = new MemPalace();
      const input = { key: 'location-1', data: { value: 'test data' } };
      
      expect(palace.shouldStore(input, ctx)).toBe(true);
      palace.store(input, ctx);
      
      const results = palace.retrieve('location-1', ctx);
      expect(results.length).toBeGreaterThan(0);
    });

    it('LangMem should handle semantic retrieval', () => {
      const langmem = new LangMem();
      const input = { text: 'This is a longer text content for semantic matching' };
      
      expect(langmem.shouldStore(input, ctx)).toBe(true);
      langmem.store(input, ctx);
      
      const results = langmem.retrieve('semantic', ctx);
      expect(Array.isArray(results)).toBe(true);
    });

    it('Procedural should store workflows', () => {
      const procedural = new Procedural();
      const input = { 
        procedure: 'deploy-app', 
        steps: ['build', 'test', 'deploy', 'verify'] 
      };
      
      expect(procedural.shouldStore(input, ctx)).toBe(true);
      procedural.store(input, ctx);
      
      const results = procedural.retrieve('deploy', ctx);
      expect(results.length).toBeGreaterThan(0);
    });

    it('Episodic should store events', () => {
      const episodic = new Episodic();
      const input = { 
        event: 'User deployed application to production environment',
        participants: ['user1', 'system'],
        location: 'production'
      };
      
      expect(episodic.shouldStore(input, ctx)).toBe(true);
      episodic.store(input, ctx);
      
      const results = episodic.retrieve('deployed', ctx);
      expect(Array.isArray(results)).toBe(true);
    });

    it('FailurePattern should detect recurring failures', () => {
      const fp = new FailurePattern();
      const input = { 
        error: 'Connection timeout error', 
        context: 'API call to external service',
        frequency: 3
      };
      
      expect(fp.shouldStore(input, ctx)).toBe(true);
      fp.store(input, ctx);
      
      const signals = fp.emitSignals?.() || [];
      expect(signals.length).toBeGreaterThan(0);
    });

    it('Abstraction should store high-level concepts', () => {
      const abstraction = new Abstraction();
      const input = { 
        concept: 'error-handling', 
        pattern: 'try-catch-finally',
        examples: ['file operations', 'network calls', 'database queries'] 
      };
      
      expect(abstraction.shouldStore(input, ctx)).toBe(true);
      abstraction.store(input, ctx);
      
      const results = abstraction.retrieve('error', ctx);
      expect(Array.isArray(results)).toBe(true);
    });
  });

  describe('Core Components', () => {
    it('MemoryRegistry should manage layers', () => {
      const registry = new MemoryRegistry();
      const mem0 = new Mem0();
      
      registry.register(mem0);
      expect(registry.getCount()).toBe(1);
      expect(registry.get('mem0')).toBeDefined();
      expect(registry.get('nonexistent')).toBeUndefined();
    });

    it('MemoryRouter should orchestrate without direct layer communication', async () => {
      const { router } = memorySystem;
      
      // Store data
      await router.store({ input: 'test', output: 'result' }, ctx);
      
      // Retrieve data
      const results = await router.retrieve('test', ctx);
      expect(Array.isArray(results)).toBe(true);
      
      // Verify layer names are available
      const layerNames = router.getLayerNames();
      expect(layerNames.length).toBe(8);
    });

    it('SignalBus should handle signal pipeline', () => {
      const { signalBus } = memorySystem;
      let received = false;
      
      const unsub = signalBus.subscribe('*', (signal) => {
        received = true;
      });
      
      signalBus.emit({
        id: 'test-signal',
        type: 'memory_stored',
        payload: { test: true },
        source: 'test',
        timestamp: Date.now(),
        priority: 'medium'
      });
      
      expect(received).toBe(true);
      unsub();
    });

    it('SignalProcessor should apply rules', () => {
      const processor = new SignalProcessor();
      
      const signal = {
        id: 'test',
        type: 'correction_event' as const,
        payload: { correction: 'test' },
        source: 'test',
        timestamp: Date.now(),
        priority: 'medium' as const
      };
      
      const action = processor.process(signal, ctx);
      expect(action.type).toBeDefined();
    });
  });

  describe('Fusion + Reranking', () => {
    it('FusionEngine should deduplicate entries', () => {
      const fusion = new FusionEngine();
      
      const entries: MemoryEntry[] = [
        { id: '1', layer: 'test', content: 'same content', timestamp: Date.now(), context: ctx },
        { id: '2', layer: 'test', content: 'same content', timestamp: Date.now(), context: ctx },
        { id: '3', layer: 'test', content: 'different', timestamp: Date.now(), context: ctx }
      ];
      
      const fused = fusion.fuse(entries);
      expect(fused.length).toBe(2); // Should dedupe to 2
    });

    it('Reranker should apply dynamic scoring', () => {
      const reranker = new Reranker();
      
      const entries: MemoryEntry[] = [
        { id: '1', layer: 'mem0', content: 'test query content', timestamp: Date.now(), context: ctx, score: 1.0 },
        { id: '2', layer: 'langmem', content: 'other content', timestamp: Date.now(), context: ctx, score: 0.5 }
      ];
      
      const reranked = reranker.rerank(entries, 'test query');
      expect(reranked[0].score).toBeGreaterThan(reranked[1].score);
    });
  });

  describe('Context Builder', () => {
    it('ContextBuilder should enforce token limits', () => {
      const builder = new ContextBuilder();
      
      const entries: MemoryEntry[] = [
        { id: '1', layer: 'mem0', content: 'A'.repeat(1000), timestamp: Date.now(), context: ctx },
        { id: '2', layer: 'langmem', content: 'B'.repeat(1000), timestamp: Date.now(), context: ctx }
      ];
      
      const result = builder.buildContext({
        memoryEntries: entries,
        currentInput: 'C'.repeat(500),
        options: { maxTokens: 500 }
      });
      
      expect(result.tokenCount).toBeLessThanOrEqual(500);
    });
  });

  describe('No Direct Layer Communication', () => {
    it('Layers should not call each other directly', () => {
      const mem0 = new Mem0();
      const hindsight = new Hindsight();
      
      // Store in mem0
      mem0.store({ input: 'test', output: 'result' }, ctx);
      
      // Retrieve from hindsight - should not have mem0's data
      const results = hindsight.retrieve('test', ctx);
      expect(results.length).toBe(0);
    });
  });
});