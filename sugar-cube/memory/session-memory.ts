import { promises as fs } from 'node:fs';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import type { MemoryAdapter, MemoryRecord } from './adapters.js';

export type SessionMemoryType = 'action' | 'decision' | 'artifact' | 'error' | 'summary';

export interface SessionMemoryMetadata {
  [key: string]: unknown;
  userId?: string | null;
  projectId?: string | null;
  sessionId?: string | null;
  type?: SessionMemoryType | null;
  tags?: string[];
  importance?: number;
  source?: string;
  linkedMemoryIds?: string[];
  pinned?: boolean;
}

export interface SessionMemoryEntry {
  id: string;
  sessionId: string;
  type: SessionMemoryType;
  content: string;
  createdAt: string;
  updatedAt: string;
  source: 'claude-session';
  importance: number;
  metadata?: SessionMemoryMetadata;
}

export interface CompactSessionOptions {
  keepRecent?: number;
  minImportance?: number;
  preserveTypes?: SessionMemoryType[];
}

export interface SessionMemorySummary {
  sessionId: string;
  compactionAt: string;
  entriesKept: number;
  entriesRemoved: number;
  summary: string;
  tags: string[];
}

interface StoredSessionMemoryEntry extends SessionMemoryEntry {}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function resolveSessionMemoryPath(baseDir = process.cwd()): string {
  return path.resolve(baseDir, 'session-memory.json');
}

function defaultImportance(type: SessionMemoryType): number {
  if (type === 'decision' || type === 'error') return 0.9;
  if (type === 'summary') return 0.95;
  if (type === 'artifact') return 0.6;
  return 0.45;
}

function normalizeMetadata(metadata?: SessionMemoryMetadata): SessionMemoryMetadata {
  const tags = Array.isArray(metadata?.tags) ? metadata.tags.filter(Boolean) : [];
  return {
    userId: metadata?.userId ?? null,
    projectId: metadata?.projectId ?? null,
    sessionId: metadata?.sessionId ?? null,
    type: metadata?.type ?? null,
    tags,
    importance: typeof metadata?.importance === 'number' ? clamp01(metadata.importance) : undefined,
    source: metadata?.source ?? 'claude-session',
    linkedMemoryIds: Array.isArray(metadata?.linkedMemoryIds) ? metadata.linkedMemoryIds.filter(Boolean) : [],
    pinned: metadata?.pinned ?? false,
  };
}

function createSummaryText(sessionId: string, kept: number, removed: number, tags: string[]): string {
  const tagText = tags.length > 0 ? `Tags: ${tags.join(', ')}` : 'Tags: none';
  const action = removed > 0 ? `Compacted ${removed} older session memories.` : 'No compaction was needed.';
  return `${action} Session ${sessionId} now retains ${kept} high-value memories. ${tagText}`;
}

function tokenize(text: string): string[] {
  return text.toLowerCase().split(/\W+/).filter(Boolean);
}

function similarity(queryText: string, target: string): number {
  if (!queryText) return 1;
  const queryTokens = new Set(tokenize(queryText));
  const targetTokens = tokenize(target);
  if (queryTokens.size === 0) return 0;
  const matches = targetTokens.filter((token) => queryTokens.has(token)).length;
  return matches / queryTokens.size;
}

export function createSessionMemoryService(baseDir = process.cwd()) {
  const filePath = resolveSessionMemoryPath(baseDir);
  let cache: StoredSessionMemoryEntry[] = [];
  let initialized = false;

  const load = async (): Promise<void> => {
    if (initialized) return;

    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as StoredSessionMemoryEntry[];
      cache = Array.isArray(parsed) ? parsed : [];
    } catch {
      cache = [];
    }

    initialized = true;
  };

  const persist = async (): Promise<void> => {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(cache, null, 2), 'utf-8');
  };

  const ensure = async (): Promise<void> => {
    await load();
  };

  const store = async (
    sessionId: string,
    type: SessionMemoryType,
    content: string,
    metadata?: SessionMemoryMetadata,
    options?: { id?: string },
  ): Promise<SessionMemoryEntry> => {
    await ensure();

    const now = new Date().toISOString();
    const normalized = normalizeMetadata(metadata);
    const entry: StoredSessionMemoryEntry = {
      id: options?.id ?? uuid(),
      sessionId,
      type,
      content,
      createdAt: now,
      updatedAt: now,
      source: 'claude-session',
      importance: normalized.importance ?? defaultImportance(type),
      metadata: {
        ...normalized,
        sessionId,
        type,
      },
    };

    cache.push(entry);
    await persist();

    return entry;
  };

  const listAll = async (): Promise<SessionMemoryEntry[]> => {
    await ensure();
    return [...cache].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };

  const query = async (sessionId: string, type?: SessionMemoryType, tags?: string[]): Promise<SessionMemoryEntry[]> => {
    await ensure();

    return cache
      .filter((entry) => entry.sessionId === sessionId && (!type || entry.type === type) && (!tags || tags.length === 0 || tags.every((tag) => entry.metadata?.tags?.includes(tag))))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };

  const deleteEntry = async (id: string): Promise<void> => {
    await ensure();
    cache = cache.filter((entry) => entry.id !== id);
    await persist();
  };

  const compact = async (sessionId: string, options: CompactSessionOptions = {}): Promise<SessionMemorySummary> => {
    await ensure();

    const safeOptions: Required<CompactSessionOptions> = {
      keepRecent: options.keepRecent ?? 3,
      minImportance: options.minImportance ?? 0.5,
      preserveTypes: options.preserveTypes ?? ['decision', 'error', 'summary'],
    };

    const entries = cache.filter((entry) => entry.sessionId === sessionId);
    const sorted = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const recent = sorted.slice(0, safeOptions.keepRecent);
    const preserveIds = new Set(recent.map((entry) => entry.id));

    for (const entry of entries) {
      const shouldPreserve =
        entry.metadata?.pinned === true ||
        safeOptions.preserveTypes.includes(entry.type) ||
        entry.importance >= safeOptions.minImportance;
      if (shouldPreserve) {
        preserveIds.add(entry.id);
      }
    }

    const removed = entries.filter((entry) => !preserveIds.has(entry.id));
    cache = cache.filter((entry) => preserveIds.has(entry.id) || entry.sessionId !== sessionId);

    const tags = Array.from(
      new Set(
        entries
          .filter((entry) => preserveIds.has(entry.id))
          .flatMap((entry) => entry.metadata?.tags ?? []),
      ),
    );

    const summaryEntry: StoredSessionMemoryEntry = {
      id: uuid(),
      sessionId,
      type: 'summary',
      content: createSummaryText(sessionId, preserveIds.size, removed.length, tags),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      source: 'claude-session',
      importance: 1,
      metadata: {
        tags,
        pinned: true,
        source: 'claude-session',
      },
    };

    cache.push(summaryEntry);
    await persist();

    return {
      sessionId,
      compactionAt: summaryEntry.createdAt,
      entriesKept: preserveIds.size,
      entriesRemoved: removed.length,
      summary: summaryEntry.content,
      tags,
    };
  };

  return {
    store,
    query,
    listAll,
    delete: deleteEntry,
    compact,
  };
}

export function createSessionMemoryAdapter(baseDir = process.cwd()): MemoryAdapter {
  const service = createSessionMemoryService(baseDir);

  return {
    async init(): Promise<void> {
      await service.listAll();
    },

    async put(record: MemoryRecord): Promise<void> {
      const metadata = normalizeMetadata(record.metadata as SessionMemoryMetadata | undefined);
      const sessionId = metadata.sessionId ?? record.id;
      const type = metadata.type ?? 'action';
      await service.store(
        sessionId,
        type,
        record.content,
        {
          ...metadata,
          userId: record.userId,
          projectId: record.projectId,
          sessionId,
          type,
        },
        { id: record.id },
      );
    },

    async query(userId: string, projectId: string | null, queryText: string | null, topK = 5): Promise<MemoryRecord[]> {
      const entries = await service.listAll();
      const filtered = entries.filter((entry) => {
        const metadata = entry.metadata ?? {};
        const userMatch = !userId || metadata.userId === userId;
        const projectMatch = projectId === null || metadata.projectId === projectId;
        return userMatch && projectMatch;
      });

      if (!queryText) {
        return filtered
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, topK)
          .map((entry) => ({
            id: entry.id,
            userId: entry.metadata?.userId ?? 'system',
            projectId: entry.metadata?.projectId ?? null,
            layer: 'session',
            content: entry.content,
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
            archived: false,
            reinforcement: 0,
            priorityWeight: 0.5,
            layerWeight: 0.5,
            contradictionPenalty: 0,
            contradictionTags: [],
            successCorrelation: 0.5,
            confidenceScore: 0.5,
            score: 1,
            metadata: entry.metadata,
            source: entry.source,
          }));
      }

      return filtered
        .map((entry) => ({
          entry,
          score: similarity(queryText, entry.content),
        }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK)
        .map(({ entry }) => ({
          id: entry.id,
          userId: entry.metadata?.userId ?? 'system',
          projectId: entry.metadata?.projectId ?? null,
          layer: 'session',
          content: entry.content,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          archived: false,
          reinforcement: 0,
          priorityWeight: 0.5,
          layerWeight: 0.5,
          contradictionPenalty: 0,
          contradictionTags: [],
          successCorrelation: 0.5,
          confidenceScore: 0.5,
          score: 1,
          metadata: entry.metadata,
          source: entry.source,
        }));
    },

    async listAll(userId?: string, projectId?: string | null): Promise<MemoryRecord[]> {
      const entries = await service.listAll();
      return entries
        .filter((entry) => {
          const metadata = entry.metadata ?? {};
          const userMatch = !userId || metadata.userId === userId;
          const projectMatch = projectId === undefined || metadata.projectId === projectId;
          return userMatch && projectMatch;
        })
        .map((entry) => ({
          id: entry.id,
          userId: entry.metadata?.userId ?? 'system',
          projectId: entry.metadata?.projectId ?? null,
          layer: 'session',
          content: entry.content,
          createdAt: entry.createdAt,
          updatedAt: entry.updatedAt,
          archived: false,
          reinforcement: 0,
          priorityWeight: 0.5,
          layerWeight: 0.5,
          contradictionPenalty: 0,
          contradictionTags: [],
          successCorrelation: 0.5,
          confidenceScore: 0.5,
          score: 1,
          metadata: entry.metadata,
          source: entry.source,
        }));
    },

    async delete(id: string): Promise<void> {
      await service.delete(id);
    },
  };
}

export const sessionMemoryService = createSessionMemoryService();
