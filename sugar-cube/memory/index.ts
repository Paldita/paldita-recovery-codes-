import type { Pool } from 'pg';
import { v4 as uuid } from 'uuid';
import {
  MemoryAdapter,
  MemoryLayer,
  MemoryRecord,
  PostgresMemoryAdapter,
  OpenClawMemoryAdapter,
  ClaudeMemoryAdapter,
  JsonFileMemoryAdapter,
  RedisMemoryAdapter,
  SQLiteMemoryAdapter,
  HybridMemoryAdapter,
  cosineSimilarity,
  computeRecencyDecay,
  calculateFusionScore,
  jaccardSimilarity,
} from './adapters.js';

export type { MemoryLayer, MemoryRecord } from './adapters.js';

const LAYER_DEFAULT_ADAPTER: Record<MemoryLayer, string> = {
  execution: 'execution',
  semantic: 'semantic',
  episodic: 'episodic',
  procedural: 'procedural',
  hindsight: 'hindsight',
  failurePattern: 'failurePattern',
  abstraction: 'abstraction',
  worldState: 'worldState',
  toolState: 'toolState',
};

export class MemoryManager {
  private adapters = new Map<string, MemoryAdapter>();
  private defaultAdapter = 'postgres';

  registerAdapter(name: string, adapter: MemoryAdapter): void {
    this.adapters.set(name, adapter);
  }

  async initAll(): Promise<void> {
    for (const adapter of Array.from(this.adapters.values())) {
      await adapter.init();
    }
  }

  private getAdapter(name?: string): MemoryAdapter {
    const adapterName = name || this.defaultAdapter;
    const adapter = this.adapters.get(adapterName);
    if (!adapter) {
      throw new Error(`Memory adapter not registered: ${adapterName}`);
    }
    return adapter;
  }

  private getAdapterForLayer(layer: MemoryLayer): MemoryAdapter {
    const adapterName = LAYER_DEFAULT_ADAPTER[layer];
    return this.getAdapter(adapterName);
  }

  async put(adapterName: string | undefined, record: MemoryRecord): Promise<void> {
    const adapter = this.getAdapter(adapterName);
    return adapter.put(record);
  }

  async query(adapterName: string | undefined, userId: string, projectId: string | null, queryText: string | null, topK = 5): Promise<MemoryRecord[]> {
    const adapter = this.getAdapter(adapterName);
    return adapter.query(userId, projectId, queryText, topK);
  }

  async retrieveMemory(userId: string, projectId: string | null, queryText: string | null, topK = 6, intent: 'general' | 'episodic' | 'procedural' | 'hindsight' | 'abstraction' | 'toolState' = 'general'): Promise<MemoryRecord[]> {
    const layers = this.routeRetrievalLayers(intent, queryText);
    const candidates: MemoryRecord[] = [];
    for (const layer of layers) {
      const adapter = this.getAdapterForLayer(layer);
      const results = await adapter.query(userId, projectId, queryText, topK);
      candidates.push(...results);
    }

    const expanded: MemoryRecord[] = [];
    for (const candidate of candidates.slice(0, 5)) {
      if (candidate.id && this.getAdapterForLayer(candidate.layer).getNeighbors) {
        const neighbors = await this.getAdapterForLayer(candidate.layer).getNeighbors!(candidate.id, undefined, 1);
        expanded.push(...neighbors);
      }
    }

    const allCandidates = [...candidates, ...expanded];
    const unique = new Map<string, MemoryRecord>();
    for (const record of allCandidates) {
      const existing = unique.get(record.id);
      if (!existing || (record.score ?? 0) > (existing.score ?? 0)) {
        unique.set(record.id, record);
      }
    }

    const ranking = Array.from(unique.values()).map((record) => ({
      record,
      rank: this.rankRecord(record, queryText),
    }));

    return ranking.sort((a, b) => b.rank - a.rank).slice(0, topK).map((item) => item.record);
  }

  private routeRetrievalLayers(intent: string, queryText: string | null): MemoryLayer[] {
    if (intent === 'episodic') return ['episodic', 'semantic', 'hindsight'];
    if (intent === 'procedural') return ['procedural', 'abstraction', 'semantic', 'failurePattern'];
    if (intent === 'hindsight') return ['hindsight', 'failurePattern', 'episodic'];
    if (intent === 'abstraction') return ['abstraction', 'semantic', 'procedural'];
    if (intent === 'toolState') return ['toolState', 'procedural', 'semantic'];
    if (queryText?.match(/\b(error|fail|bug|fix|issue|rollback)\b/i)) return ['failurePattern', 'hindsight', 'procedural', 'semantic'];
    return ['semantic', 'episodic', 'procedural', 'abstraction', 'hindsight', 'failurePattern', 'toolState'];
  }

  private rankRecord(record: MemoryRecord, queryText: string | null): number {
    const semanticScore = Math.min(1, Math.max(0, record.score ?? 0));
    const recency = computeRecencyDecay(record.lastAccessed ?? record.updatedAt ?? record.createdAt);
    const reinforcement = Math.min(1, Math.max(0, record.reinforcement ?? 0));
    const entityBonus = (record.entityIds?.length ?? 0) * 0.04;
    const conflictPenalty = (record.conflictScore ?? 0) * 0.1;
    const layerBonus = record.layer === 'procedural' ? 0.08 : record.layer === 'episodic' ? 0.05 : 0;
    return semanticScore * 0.5 + recency * 0.25 + reinforcement * 0.1 + entityBonus + layerBonus - conflictPenalty;
  }

  async storeLayerMemory(layer: MemoryLayer, userId: string, projectId: string | null, content: string, metadata?: Record<string, unknown>): Promise<MemoryRecord> {
    const record: MemoryRecord = {
      id: uuid(),
      userId,
      projectId,
      layer,
      content,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastAccessed: new Date().toISOString(),
      archived: false,
      reinforcement: 0,
      priorityWeight: 0.5,
      layerWeight: 0.5,
      contradictionPenalty: 0,
      contradictionTags: [],
      successCorrelation: 0.5,
      confidenceScore: 0.5,
      score: 0,
      metadata,
      source: layer,
    };
    record.layerWeight = record.layerWeight ?? 0.5;
    record.score = 0;

    const adapter = this.getAdapterForLayer(layer);
    await adapter.put(record);
    return record;
  }

  async reinforceMemory(id: string, layer: MemoryLayer, increment = 1): Promise<void> {
    const adapter = this.getAdapterForLayer(layer);
    const records = await adapter.listAll?.();
    if (!records) return;
    const record = records.find((entry) => entry.id === id);
    if (!record) return;
    record.reinforcement = (record.reinforcement ?? 0) + increment;
    record.lastAccessed = new Date().toISOString();
    record.score = calculateFusionScore(record, 0.7);
    await adapter.put(record);
  }

  async restoreLegacyMemories(records: Array<Omit<MemoryRecord, 'id' | 'createdAt' | 'updatedAt' | 'score'>>): Promise<void> {
    for (const legacy of records) {
      const record: MemoryRecord = {
        id: uuid(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        score: 0,
        lastAccessed: new Date().toISOString(),
        archived: false,
        reinforcement: legacy.reinforcement ?? 0,
        priorityWeight: legacy.priorityWeight ?? 0.5,
        layerWeight: legacy.layerWeight ?? 0.5,
        contradictionPenalty: legacy.contradictionPenalty ?? 0,
        contradictionTags: legacy.contradictionTags ?? [],
        successCorrelation: legacy.successCorrelation ?? 0.5,
        confidenceScore: legacy.confidenceScore ?? 0.5,
        ...legacy,
      };
      const adapter = this.getAdapterForLayer(record.layer);
      await adapter.put(record);
    }
  }

  async decayMemories(userId?: string, projectId?: string | null): Promise<void> {
    for (const adapter of Array.from(this.adapters.values())) {
      if (!adapter.listAll) continue;
      const records = await adapter.listAll(userId, projectId);
      for (const record of records) {
        record.score = calculateFusionScore(record, 0.5);
        await adapter.put(record);
      }
    }
  }

  async consolidateMemories(threshold = 0.85): Promise<void> {
    for (const adapter of Array.from(this.adapters.values())) {
      if (!adapter.listAll) continue;
      const records = await adapter.listAll();
      for (let i = 0; i < records.length; i += 1) {
        for (let j = i + 1; j < records.length; j += 1) {
          const a = records[i];
          const b = records[j];
          if (a.userId !== b.userId || a.projectId !== b.projectId || a.layer !== b.layer) continue;
          if (a.archived || b.archived) continue;
          if (jaccardSimilarity(a.content, b.content) > threshold) {
            const keep = (a.reinforcement ?? 0) >= (b.reinforcement ?? 0) ? a : b;
            const archive = keep === a ? b : a;
            archive.archived = true;
            archive.updatedAt = new Date().toISOString();
            archive.score = 0;
            await adapter.put(archive);
            await adapter.put(keep);
          }
        }
      }
    }
  }

  async archiveInactive(days = 30): Promise<void> {
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    for (const adapter of Array.from(this.adapters.values())) {
      if (!adapter.listAll) continue;
      const records = await adapter.listAll();
      for (const record of records) {
        const lastSeen = new Date(record.lastAccessed ?? record.updatedAt ?? record.createdAt).getTime();
        if (lastSeen < cutoff && !record.archived) {
          record.archived = true;
          record.updatedAt = new Date().toISOString();
          await adapter.put(record);
        }
      }
    }
  }

  async pruneLowScore(minScore = 0.1, olderThanDays = 90): Promise<void> {
    const cutoff = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
    for (const adapter of Array.from(this.adapters.values())) {
      if (!adapter.listAll || !adapter.delete) continue;
      const records = await adapter.listAll();
      for (const record of records) {
        const created = new Date(record.createdAt).getTime();
        if ((record.score ?? 0) < minScore && created < cutoff) {
          await adapter.delete(record.id);
        }
      }
    }
  }
}

const memoryManager = new MemoryManager();

export async function initializeMemory(pool: Pool | null, redis: any, sqlitePath?: string): Promise<void> {
  const postgresAdapter = pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(process.cwd(), 'local-postgres-fallback');
  memoryManager.registerAdapter('postgres', postgresAdapter);
  memoryManager.registerAdapter('semantic', postgresAdapter);
  memoryManager.registerAdapter('episodic', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(process.cwd(), 'episodic'));
  memoryManager.registerAdapter('procedural', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(process.cwd(), 'procedural'));
  memoryManager.registerAdapter('failurePattern', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(process.cwd(), 'failurePattern'));
  memoryManager.registerAdapter('abstraction', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(process.cwd(), 'abstraction'));
  memoryManager.registerAdapter('toolState', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(process.cwd(), 'toolState'));

  memoryManager.registerAdapter('execution', new RedisMemoryAdapter(redis ?? null, process.cwd(), 'execution', 'execution'));
  memoryManager.registerAdapter('hindsight', new HybridMemoryAdapter(new RedisMemoryAdapter(redis ?? null, process.cwd(), 'hindsight', 'hindsight'), pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(process.cwd(), 'hindsight')));

  memoryManager.registerAdapter('worldState', new SQLiteMemoryAdapter(process.cwd(), 'world-state', sqlitePath));
  memoryManager.registerAdapter('openclaw', new OpenClawMemoryAdapter(process.cwd()));
  memoryManager.registerAdapter('claude', new ClaudeMemoryAdapter(process.cwd()));

  await memoryManager.initAll();
}

export async function storeMemory(userId: string, projectId: string | null, content: string, adapterName = 'postgres', metadata?: Record<string, unknown>, layer: MemoryLayer = 'semantic'): Promise<void> {
  const record: MemoryRecord = {
    id: uuid(),
    userId,
    projectId,
    layer,
    content,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastAccessed: new Date().toISOString(),
    archived: false,
    reinforcement: 0,
    priorityWeight: 0.5,
    layerWeight: 0.5,
    contradictionPenalty: 0,
    contradictionTags: [],
    successCorrelation: 0.5,
    confidenceScore: 0.5,
    score: 0,
    metadata,
    source: adapterName,
  };
  record.layerWeight = record.layerWeight ?? 0.5;
  await memoryManager.put(adapterName, record);
}


export async function getMemory(userId: string, projectId: string | null, queryText: string | null, topK = 5, adapterName = 'postgres'): Promise<MemoryRecord[]> {
  return memoryManager.query(adapterName, userId, projectId, queryText, topK);
}

export async function retrieveMemory(userId: string, projectId: string | null, queryText: string | null, topK = 6, intent: 'general' | 'episodic' | 'procedural' | 'hindsight' | 'abstraction' | 'toolState' = 'general'): Promise<MemoryRecord[]> {
  return memoryManager.retrieveMemory(userId, projectId, queryText, topK, intent);
}

export function createMemorySystem(pool: Pool | null, redis: any, sqlitePath?: string) {
  return {
    initialize: () => initializeMemory(pool, redis, sqlitePath),
    storeMemory,
    getMemory,
    retrieveMemory,
    memoryManager,
    storeLayerMemory: (layer: MemoryLayer, userId: string, projectId: string | null, content: string, metadata?: Record<string, unknown>) => memoryManager.storeLayerMemory(layer, userId, projectId, content, metadata),
    reinforceMemory: (id: string, layer: MemoryLayer, increment = 1) => memoryManager.reinforceMemory(id, layer, increment),
    restoreLegacyMemories: (records: Array<Omit<MemoryRecord, 'id' | 'createdAt' | 'updatedAt' | 'score'>>) => memoryManager.restoreLegacyMemories(records),
    decayMemories: (userId?: string, projectId?: string | null) => memoryManager.decayMemories(userId, projectId),
    consolidateMemories: (threshold?: number) => memoryManager.consolidateMemories(threshold),
    archiveInactive: (days?: number) => memoryManager.archiveInactive(days),
    pruneLowScore: (minScore?: number, olderThanDays?: number) => memoryManager.pruneLowScore(minScore, olderThanDays),
  };
}
