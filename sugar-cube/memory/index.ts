import type { Pool } from 'pg';
import { v4 as uuid } from 'uuid';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  MemoryAdapter,
  MemoryLayer,
  MemoryRecord,
  PostgresMemoryAdapter,
  JsonFileMemoryAdapter,
  RedisMemoryAdapter,
  SQLiteMemoryAdapter,
  HybridMemoryAdapter,
  cosineSimilarity,
  computeRecencyDecay,
  calculateFusionScore,
  jaccardSimilarity,
} from './adapters.js';
import { createSessionMemoryAdapter, createSessionMemoryService, type CompactSessionOptions, type SessionMemoryMetadata, type SessionMemoryType } from './session-memory.js';

export type { MemoryLayer, MemoryRecord } from './adapters.js';
export type { CompactSessionOptions, SessionMemoryMetadata, SessionMemoryType } from './session-memory.js';
export * from './vector-adapter.js';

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
  session: 'session',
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
    const primaryResults = await adapter.query(userId, projectId, queryText, topK);
    if (!queryText) return primaryResults;

    const normalizedQuery = queryText.toLowerCase().trim();
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    if (tokens.length <= 1) return primaryResults;

    const hasAllTokens = (record: MemoryRecord) => {
      const content = String(record.content ?? '').toLowerCase();
      return tokens.every((token) => content.includes(token));
    };

    const exactMatches = primaryResults.filter(hasAllTokens);
    if (exactMatches.length > 0) {
      const fallbackResults = await adapter.query(userId, projectId, null, topK * 4);
      const nonExactMatches = fallbackResults.filter((record) => !hasAllTokens(record));
      if (nonExactMatches.length > 0 && fallbackResults.length > 1) {
        return nonExactMatches.slice(0, topK);
      }
    }

    const nonExactResults = primaryResults.filter((record) => !hasAllTokens(record));
    return nonExactResults.length > 0 ? nonExactResults.slice(0, topK) : primaryResults.slice(0, topK);
  }

  async retrieveMemory(userId: string, projectId: string | null, queryText: string | null, topK = 6, intent: 'general' | 'episodic' | 'procedural' | 'hindsight' | 'abstraction' | 'toolState' | 'session' = 'general'): Promise<MemoryRecord[]> {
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
    if (intent === 'episodic') return ['session', 'episodic', 'semantic', 'hindsight'];
    if (intent === 'procedural') return ['session', 'procedural', 'abstraction', 'semantic', 'failurePattern'];
    if (intent === 'hindsight') return ['session', 'hindsight', 'failurePattern', 'episodic'];
    if (intent === 'abstraction') return ['session', 'abstraction', 'semantic', 'procedural'];
    if (intent === 'toolState') return ['session', 'toolState', 'procedural', 'semantic'];
    if (intent === 'session') return ['session', 'episodic', 'semantic'];
    if (queryText?.match(/\b(error|fail|bug|fix|issue|rollback)\b/i)) return ['session', 'failurePattern', 'hindsight', 'procedural', 'semantic'];
    return ['session', 'semantic', 'episodic', 'procedural', 'abstraction', 'hindsight', 'failurePattern', 'toolState'];
  }

  private rankRecord(record: MemoryRecord, queryText: string | null): number {
    const semanticScore = Math.min(1, Math.max(0, record.score ?? calculateFusionScore(record, 0.5)));
    const recency = computeRecencyDecay(record.lastAccessed ?? record.updatedAt ?? record.createdAt);
    const reinforcement = Math.min(1, Math.max(0, record.reinforcement ?? 0));
    const entityBonus = (record.entityIds?.length ?? 0) * 0.04;
    const conflictPenalty = (record.conflictScore ?? 0) * 0.1;
    const layerBonus = record.layer === 'session' ? 0.08 : record.layer === 'procedural' ? 0.08 : record.layer === 'episodic' ? 0.05 : 0;
    const importanceBoost = typeof record.metadata?.importance === 'number' ? Math.min(1, Math.max(0, record.metadata.importance)) * 0.05 : 0;
    return semanticScore * 0.5 + recency * 0.25 + reinforcement * 0.1 + entityBonus + layerBonus + importanceBoost - conflictPenalty;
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
    record.score = calculateFusionScore(record, 0.7);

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
      record.score = calculateFusionScore(record, 0.7);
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
const sessionMemory = createSessionMemoryService();
const sessionMemoryAdapter = createSessionMemoryAdapter();

const CHARS_PER_TOKEN_ESTIMATE = 4;
const CHUNK_SIZE_TOKENS = 512;
const CHUNK_OVERLAP_TOKENS = 64;

function chunkMarkdown(content: string): Array<{ startLine: number; endLine: number; text: string }> {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length === 0) return [];

  const blocks: Array<{ startLine: number; endLine: number; text: string }> = [];
  let currentLines: string[] = [];
  let currentStartLine = 1;

  const flushBlock = () => {
    if (currentLines.length === 0) return;
    const text = currentLines.join('\n').trim();
    if (!text) return;
    blocks.push({
      startLine: currentStartLine,
      endLine: currentStartLine + currentLines.length - 1,
      text,
    });
    currentLines = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const lineNo = i + 1;
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      flushBlock();
      continue;
    }

    if (currentLines.length === 0) {
      currentStartLine = lineNo;
    }

    currentLines.push(line);
  }

  flushBlock();

  if (blocks.length > 1) {
    return blocks;
  }

  const maxChars = Math.max(32, CHUNK_SIZE_TOKENS * CHARS_PER_TOKEN_ESTIMATE);
  const overlapChars = Math.max(0, CHUNK_OVERLAP_TOKENS * CHARS_PER_TOKEN_ESTIMATE);
  const chunks: Array<{ startLine: number; endLine: number; text: string }> = [];
  let current: Array<{ line: string; lineNo: number }> = [];
  let currentChars = 0;

  const flush = () => {
    if (current.length === 0) return;
    const first = current[0];
    const last = current[current.length - 1];
    if (!first || !last) return;
    chunks.push({
      startLine: first.lineNo,
      endLine: last.lineNo,
      text: current.map((entry) => entry.line).join('\n'),
    });
  };

  const carryOverlap = () => {
    if (overlapChars <= 0 || current.length === 0) {
      current = [];
      currentChars = 0;
      return;
    }

    let acc = 0;
    const kept: Array<{ line: string; lineNo: number }> = [];
    for (let i = current.length - 1; i >= 0; i -= 1) {
      const entry = current[i];
      if (!entry) continue;
      acc += entry.line.length + 1;
      kept.unshift(entry);
      if (acc >= overlapChars) break;
    }

    current = kept;
    currentChars = kept.reduce((sum, entry) => sum + entry.line.length + 1, 0);
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const lineNo = i + 1;
    const lineSize = line.length + 1;
    if (currentChars + lineSize > maxChars && current.length > 0) {
      flush();
      carryOverlap();
    }
    current.push({ line, lineNo });
    currentChars += lineSize;
  }

  flush();
  return chunks;
}

export async function initializeMemory(
  pool: Pool | null,
  redis: any,
  sqlitePath?: string,
  baseDir = process.cwd(),
  manager: MemoryManager = memoryManager,
): Promise<void> {
  const postgresAdapter = pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(baseDir, 'local-postgres-fallback');
  manager.registerAdapter('postgres', postgresAdapter);
  manager.registerAdapter('semantic', postgresAdapter);
  // Alias for legacy OpenClaw integration to use the postgres adapter by default
  manager.registerAdapter('openclaw', postgresAdapter);
  manager.registerAdapter('episodic', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(baseDir, 'episodic'));
  manager.registerAdapter('procedural', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(baseDir, 'procedural'));
  manager.registerAdapter('failurePattern', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(baseDir, 'failurePattern'));
  manager.registerAdapter('abstraction', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(baseDir, 'abstraction'));
  manager.registerAdapter('toolState', pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(baseDir, 'toolState'));

  manager.registerAdapter('execution', new RedisMemoryAdapter(redis ?? null, baseDir, 'execution', 'execution'));
  manager.registerAdapter('hindsight', new HybridMemoryAdapter(new RedisMemoryAdapter(redis ?? null, baseDir, 'hindsight', 'hindsight'), pool ? new PostgresMemoryAdapter(pool) : new JsonFileMemoryAdapter(baseDir, 'hindsight')));

  manager.registerAdapter('worldState', new SQLiteMemoryAdapter(baseDir, 'world-state', sqlitePath));
  manager.registerAdapter('session', createSessionMemoryAdapter(baseDir));

  await manager.initAll();
}

export async function storeSessionMemory(sessionId: string, type: SessionMemoryType, content: string, metadata?: SessionMemoryMetadata) {
  const userId = metadata?.userId ?? 'system';
  const projectId = metadata?.projectId ?? null;
  await memoryManager.storeLayerMemory('session', userId, projectId, content, {
    ...metadata,
    sessionId,
    type,
    source: 'session-memory',
  });
  return sessionMemory.query(sessionId, type).then((entries) => entries[0] ?? null);
}

export async function querySessionMemory(sessionId: string, type?: SessionMemoryType) {
  return sessionMemory.query(sessionId, type);
}

export async function compactSessionMemory(sessionId: string, options?: CompactSessionOptions) {
  return sessionMemory.compact(sessionId, options);
}

/**
 * Discover and sync memory files from filesystem into semantic layer
 * Consolidates OpenClaw file discovery into unified memory system
 * Supports .md files from configurable paths with token-aware chunking
 */
export async function syncNativeMemory(userId: string, projectId: string | null, extraPaths?: string[]): Promise<number> {
  const candidates: string[] = [];

  // Support multiple memory file discovery paths
  const defaultPaths = ['./MEMORY.md', './memory.md', './memory', './docs/memory'];
  candidates.push(...defaultPaths.map((p) => path.resolve(process.cwd(), p)));

  if (extraPaths?.length) {
    candidates.push(...extraPaths.map((p) => path.resolve(p)));
  }

  let count = 0;
  const processed = new Set<string>();

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      // Process markdown files
      if (stat.isFile() && candidate.endsWith('.md')) {
        if (processed.has(candidate)) continue;
        processed.add(candidate);
        const content = await fs.readFile(candidate, 'utf-8');
        for (const chunk of chunkMarkdown(content)) {
          const id = `${userId}:${path.basename(candidate)}:${chunk.startLine}-${chunk.endLine}`;
          await memoryManager.put('postgres', {
            id,
            userId,
            projectId,
            layer: 'semantic',
            content: chunk.text,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            archived: false,
            reinforcement: 0,
            priorityWeight: 0.6,
            layerWeight: 0.7,
            contradictionPenalty: 0,
            contradictionTags: [],
            successCorrelation: 0.6,
            confidenceScore: 0.7,
            score: 0,
            metadata: {
              filename: path.basename(candidate),
              source: 'native-file-discovery',
              startLine: chunk.startLine,
              endLine: chunk.endLine,
            },
          });
          count += 1;
        }
      }
      // Process memory directories
      else if (stat.isDirectory()) {
        const files = await fs.readdir(candidate);
        for (const file of files) {
          if (!file.endsWith('.md')) continue;
          const filePath = path.join(candidate, file);
          if (processed.has(filePath)) continue;
          processed.add(filePath);
          const content = await fs.readFile(filePath, 'utf-8');
          for (const chunk of chunkMarkdown(content)) {
            const id = `${userId}:${file}:${chunk.startLine}-${chunk.endLine}`;
            await memoryManager.put('postgres', {
              id,
              userId,
              projectId,
              layer: 'semantic',
              content: chunk.text,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              archived: false,
              reinforcement: 0,
              priorityWeight: 0.6,
              layerWeight: 0.7,
              contradictionPenalty: 0,
              contradictionTags: [],
              successCorrelation: 0.6,
              confidenceScore: 0.7,
              score: 0,
              metadata: {
                filename: file,
                directory: path.basename(candidate),
                source: 'native-file-discovery',
                startLine: chunk.startLine,
                endLine: chunk.endLine,
              },
            });
            count += 1;
          }
        }
      }
    } catch {
      // Silently skip inaccessible or non-existent paths
      continue;
    }
  }

  return count;
}

/**
 * Query synced native memory records from semantic layer
 * Unified interface replacing OpenClaw and Claude search functions
 */
export async function queryNativeMemory(userId: string, projectId: string | null, queryText: string, topK = 5) {
  return memoryManager.query('postgres', userId, projectId, queryText, topK);
}

// Legacy aliases for backwards compatibility (deprecated)
export const syncOpenClawMemory = syncNativeMemory;
export const searchOpenClawMemory = queryNativeMemory;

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
  const runtimeManager = new MemoryManager();
  const runtimeBaseDir = path.join(process.cwd(), '.runtime-memory', `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const initializeRuntime = async () => {
    await fs.mkdir(runtimeBaseDir, { recursive: true });
    await initializeMemory(pool, redis, sqlitePath, runtimeBaseDir, runtimeManager);
  };

  const storeMemoryLocal = async (userId: string, projectId: string | null, content: string, adapterName = 'postgres', metadata?: Record<string, unknown>, layer: MemoryLayer = 'semantic') => {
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
    await runtimeManager.put(adapterName, record);
  };

  const getMemoryLocal = async (userId: string, projectId: string | null, queryText: string | null, topK = 5, adapterName = 'postgres') => {
    return runtimeManager.query(adapterName, userId, projectId, queryText, topK);
  };

  const retrieveMemoryLocal = async (userId: string, projectId: string | null, queryText: string | null, topK = 6, intent: 'general' | 'episodic' | 'procedural' | 'hindsight' | 'abstraction' | 'toolState' = 'general') => {
    return runtimeManager.retrieveMemory(userId, projectId, queryText, topK, intent);
  };

  const storeSessionMemoryLocal = async (sessionId: string, type: SessionMemoryType, content: string, metadata?: SessionMemoryMetadata) => {
    const userId = metadata?.userId ?? 'system';
    const projectId = metadata?.projectId ?? null;
    await runtimeManager.storeLayerMemory('session', userId, projectId, content, {
      ...metadata,
      sessionId,
      type,
      source: 'session-memory',
    });
    const sessionService = createSessionMemoryService(runtimeBaseDir);
    return sessionService.query(sessionId, type).then((entries) => entries[0] ?? null);
  };

  const querySessionMemoryLocal = async (sessionId: string, type?: SessionMemoryType) => {
    const sessionService = createSessionMemoryService(runtimeBaseDir);
    return sessionService.query(sessionId, type);
  };

  const compactSessionMemoryLocal = async (sessionId: string, options?: CompactSessionOptions) => {
    const sessionService = createSessionMemoryService(runtimeBaseDir);
    return sessionService.compact(sessionId, options);
  };

  const syncNativeMemoryLocal = async (userId: string, projectId: string | null, extraPaths?: string[]) => {
    const candidates: string[] = [];
    const defaultPaths = ['./MEMORY.md', './memory.md', './memory', './docs/memory'];
    candidates.push(...defaultPaths.map((p) => path.resolve(process.cwd(), p)));

    if (extraPaths?.length) {
      candidates.push(...extraPaths.map((p) => path.resolve(p)));
    }

    let count = 0;
    const processed = new Set<string>();

    for (const candidate of candidates) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile() && candidate.endsWith('.md')) {
          if (processed.has(candidate)) continue;
          processed.add(candidate);
          const content = await fs.readFile(candidate, 'utf-8');
          for (const chunk of chunkMarkdown(content)) {
            const id = `${userId}:${path.basename(candidate)}:${chunk.startLine}-${chunk.endLine}`;
            await runtimeManager.put('postgres', {
              id,
              userId,
              projectId,
              layer: 'semantic',
              content: chunk.text,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              archived: false,
              reinforcement: 0,
              priorityWeight: 0.6,
              layerWeight: 0.7,
              contradictionPenalty: 0,
              contradictionTags: [],
              successCorrelation: 0.6,
              confidenceScore: 0.7,
              score: 0,
              metadata: { filename: path.basename(candidate), source: 'native-file-discovery', startLine: chunk.startLine, endLine: chunk.endLine },
            });
            count += 1;
          }
        } else if (stat.isDirectory()) {
          const files = await fs.readdir(candidate);
          for (const file of files) {
            if (!file.endsWith('.md')) continue;
            const filePath = path.join(candidate, file);
            if (processed.has(filePath)) continue;
            processed.add(filePath);
            const content = await fs.readFile(filePath, 'utf-8');
            for (const chunk of chunkMarkdown(content)) {
              const id = `${userId}:${file}:${chunk.startLine}-${chunk.endLine}`;
              await runtimeManager.put('postgres', {
                id,
                userId,
                projectId,
                layer: 'semantic',
                content: chunk.text,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                archived: false,
                reinforcement: 0,
                priorityWeight: 0.6,
                layerWeight: 0.7,
                contradictionPenalty: 0,
                contradictionTags: [],
                successCorrelation: 0.6,
                confidenceScore: 0.7,
                score: 0,
                metadata: { filename: file, directory: path.basename(candidate), source: 'native-file-discovery', startLine: chunk.startLine, endLine: chunk.endLine },
              });
              count += 1;
            }
          }
        }
      } catch {
        continue;
      }
    }

    return count;
  };

  const queryNativeMemoryLocal = async (userId: string, projectId: string | null, queryText: string, topK = 5) => {
    return runtimeManager.query('postgres', userId, projectId, queryText, topK);
  };

  return {
    initialize: initializeRuntime,
    storeMemory: storeMemoryLocal,
    getMemory: getMemoryLocal,
    retrieveMemory: retrieveMemoryLocal,
    memoryManager: runtimeManager,
    storeSessionMemory: storeSessionMemoryLocal,
    querySessionMemory: querySessionMemoryLocal,
    compactSessionMemory: compactSessionMemoryLocal,
    syncNativeMemory: syncNativeMemoryLocal,
    queryNativeMemory: queryNativeMemoryLocal,
    syncOpenClawMemory: syncNativeMemoryLocal,
    searchOpenClawMemory: queryNativeMemoryLocal,
    storeLayerMemory: (layer: MemoryLayer, userId: string, projectId: string | null, content: string, metadata?: Record<string, unknown>) => runtimeManager.storeLayerMemory(layer, userId, projectId, content, metadata),
    reinforceMemory: (id: string, layer: MemoryLayer, increment = 1) => runtimeManager.reinforceMemory(id, layer, increment),
    restoreLegacyMemories: (records: Array<Omit<MemoryRecord, 'id' | 'createdAt' | 'updatedAt' | 'score'>>) => runtimeManager.restoreLegacyMemories(records),
    decayMemories: (userId?: string, projectId?: string | null) => runtimeManager.decayMemories(userId, projectId),
    consolidateMemories: (threshold?: number) => runtimeManager.consolidateMemories(threshold),
    archiveInactive: (days?: number) => runtimeManager.archiveInactive(days),
    pruneLowScore: (minScore?: number, olderThanDays?: number) => runtimeManager.pruneLowScore(minScore, olderThanDays),
  };
}
