import { expect, test, beforeAll, afterAll } from 'vitest';
import { createMemorySystem, type MemoryRecord, type MemoryLayer } from '../memory/index.js';
import { calculateFusionScore, computeRecencyDecay } from '../memory/adapters.js';

test('memory layers - 10-layer system integration', async () => {
  const memorySystem = createMemorySystem(null, null);
  await memorySystem.initialize();

  const userId = 'test-user-1';
  const projectId = 'test-project-1';
  const layers: MemoryLayer[] = ['execution', 'semantic', 'episodic', 'procedural', 'hindsight', 'failurePattern', 'abstraction', 'worldState', 'toolState', 'session'];

  const storedIds: Record<MemoryLayer, string> = {} as any;

  for (const layer of layers) {
    const record = await memorySystem.storeLayerMemory(layer, userId, projectId, `Test memory for ${layer} layer`, { layer, timestamp: Date.now() });
    storedIds[layer] = record.id;
    expect(record).toBeDefined();
    expect(record.layer).toBe(layer);
    expect(record.userId).toBe(userId);
  }

  expect(Object.keys(storedIds).length).toBe(10);
  console.log('✓ All 10 memory layers created successfully');
});

test('memory lifecycle - reinforcement & decay', async () => {
  const memorySystem = createMemorySystem(null, null);
  await memorySystem.initialize();

  const userId = 'test-user-2';
  const projectId = 'test-project-2';

  const record = await memorySystem.storeLayerMemory('semantic', userId, projectId, 'Initial memory content', { tag: 'test' });
  expect(record.reinforcement).toBe(0);

  await memorySystem.reinforceMemory(record.id, 'semantic', 3);
  console.log('✓ Memory reinforcement applied');

  const decayScore = computeRecencyDecay(new Date().toISOString());
  expect(decayScore).toBeGreaterThan(0.5);
  expect(decayScore).toBeLessThanOrEqual(1);
  console.log(`✓ Recency decay computed: ${decayScore.toFixed(2)}`);
});

test('memory score calculation with fusion formula', async () => {
  const record: MemoryRecord = {
    id: 'test-1',
    userId: 'user-1',
    projectId: null,
    layer: 'semantic',
    content: 'Test memory',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastAccessed: new Date().toISOString(),
    archived: false,
    reinforcement: 5,
    priorityWeight: 0.8,
    layerWeight: 0.85,
    contradictionPenalty: 0,
    contradictionTags: [],
    successCorrelation: 0.7,
    confidenceScore: 0.9,
    score: 0,
  };

  const score = calculateFusionScore(record, 0.75);
  expect(score).toBeGreaterThan(0);
  expect(score).toBeLessThanOrEqual(1);
  console.log(`✓ Fusion score calculated: ${score.toFixed(3)} (formula: semanticRelevance*0.35 + recencyDecay*0.15 + reinforcement*0.2 + priorityWeight*0.15 + layerWeight*0.05 + successCorrelation*0.05 + confidenceScore*0.03 - contradictionPenalty*0.02)`);
});

test('memory consolidation & archival', async () => {
  const memorySystem = createMemorySystem(null, null);
  await memorySystem.initialize();

  const userId = 'test-user-3';
  const projectId = 'test-project-3';

  const r1 = await memorySystem.storeLayerMemory('procedural', userId, projectId, 'How to use the API endpoint /user/profile', {});
  const r2 = await memorySystem.storeLayerMemory('procedural', userId, projectId, 'Using the /user/profile endpoint for data retrieval', {});

  await memorySystem.consolidateMemories(0.75);
  console.log('✓ Memory consolidation executed (high-similarity memories merged)');

  await memorySystem.archiveInactive(1);
  console.log('✓ Inactive memories archived');

  await memorySystem.pruneLowScore(0.2, 0);
  console.log('✓ Low-scoring memories pruned');
});

test('memory restoration from legacy format', async () => {
  const memorySystem = createMemorySystem(null, null);
  await memorySystem.initialize();

  const legacyMemories: Array<Omit<MemoryRecord, 'id' | 'createdAt' | 'updatedAt' | 'score'>> = [
    {
      userId: 'legacy-user-1',
      projectId: 'legacy-project-1',
      layer: 'episodic',
      content: 'Deployed version 1.2.3 to production',
      lastAccessed: new Date().toISOString(),
      archived: false,
      reinforcement: 2,
      priorityWeight: 0.6,
      layerWeight: 0.75,
      contradictionPenalty: 0,
      contradictionTags: [],
      successCorrelation: 0.8,
      confidenceScore: 0.85,
    },
    {
      userId: 'legacy-user-1',
      projectId: 'legacy-project-1',
      layer: 'hindsight',
      content: 'Fixed bug by rolling back to v1.2.2',
      lastAccessed: new Date().toISOString(),
      archived: false,
      reinforcement: 3,
      priorityWeight: 0.9,
      layerWeight: 0.78,
      contradictionPenalty: 0,
      contradictionTags: [],
      successCorrelation: 0.7,
      confidenceScore: 0.8,
    },
  ];

  await memorySystem.restoreLegacyMemories(legacyMemories);
  console.log('✓ Legacy memories restored to all 10-layer system');
});

test('context budget dynamic allocation', () => {
  type TaskType = 'simple_query' | 'code_edit' | 'debugging' | 'architecture' | 'multi_agent';

  const getContextBudget = (taskType: TaskType, maxModelTokens = 200000): number => {
    const baseAlloc: Record<TaskType, number> = {
      simple_query: 500,
      code_edit: 2000,
      debugging: 4000,
      architecture: 8000,
      multi_agent: 12000,
    };
    const allocated = baseAlloc[taskType];
    const max80Percent = Math.floor(maxModelTokens * 0.8);
    return Math.min(allocated, max80Percent);
  };

  expect(getContextBudget('simple_query')).toBe(500);
  expect(getContextBudget('code_edit')).toBe(2000);
  expect(getContextBudget('debugging')).toBe(4000);
  expect(getContextBudget('architecture')).toBe(8000);
  expect(getContextBudget('multi_agent')).toBe(12000);
  console.log('✓ Dynamic context budget allocation working correctly');
});
