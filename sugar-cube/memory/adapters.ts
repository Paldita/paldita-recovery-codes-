import type { Pool } from 'pg';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { v4 as uuid } from 'uuid';
import { embedWithOpia } from '../providers/opia/index.js';
import type { RedisClientType } from 'redis';

export type MemoryLayer =
  | 'execution'
  | 'semantic'
  | 'episodic'
  | 'procedural'
  | 'hindsight'
  | 'failurePattern'
  | 'abstraction'
  | 'worldState'
  | 'toolState'
  | 'session';

export type GraphRelation =
  | 'related_to'
  | 'caused_by'
  | 'superseded_by'
  | 'learned_from'
  | 'triggered_by'
  | 'depends_on';

export interface GraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  relation: GraphRelation;
  strength: number;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface GraphEntity {
  id: string;
  label: string;
  canonicalForm: string;
  aliases: string[];
  metadata?: Record<string, unknown>;
}

export type MemoryRecord = {
  id: string;
  userId: string;
  projectId: string | null;
  layer: MemoryLayer;
  content: string;
  createdAt: string;
  updatedAt: string;
  lastAccessed?: string;
  archived?: boolean;
  reinforcement?: number;
  priorityWeight?: number;
  layerWeight?: number;
  contradictionPenalty?: number;
  contradictionTags?: string[];
  successCorrelation?: number;
  confidenceScore?: number;
  score?: number;
  metadata?: Record<string, unknown>;
  embedding?: number[];
  source?: string;
  truthState?: 'verified' | 'disputed' | 'superseded' | 'unknown';
  conflictScore?: number;
  isConflicted?: boolean;
  supersededBy?: string | null;
  entityIds?: string[];
  clusterId?: string | null;
  clusterSummary?: string | null;
};

export interface MemoryAdapter {
  init(): Promise<void>;
  put(record: MemoryRecord): Promise<void>;
  query(userId: string, projectId: string | null, queryText: string | null, topK?: number): Promise<MemoryRecord[]>;
  listAll?(userId?: string, projectId?: string | null): Promise<MemoryRecord[]>;
  delete?(id: string): Promise<void>;
  close?(): Promise<void>;
  getNeighbors?(id: string, relation?: GraphRelation, depth?: number): Promise<MemoryRecord[]>;
  linkRecords?(sourceId: string, targetId: string, relation: GraphRelation, strength?: number, metadata?: Record<string, unknown>): Promise<void>;
}

const LAYER_WEIGHTS: Record<MemoryLayer, number> = {
  execution: 0.9,
  semantic: 0.85,
  episodic: 0.75,
  procedural: 0.72,
  hindsight: 0.78,
  failurePattern: 0.7,
  abstraction: 0.82,
  worldState: 0.88,
  toolState: 0.8,
  session: 0.93,
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function readMetadataImportance(record: MemoryRecord): number {
  const importance = typeof record.metadata?.importance === 'number' ? record.metadata.importance : 0.5;
  return clamp01(importance);
}

function readMetadataTagBoost(record: MemoryRecord): number {
  const tags = Array.isArray(record.metadata?.tags) ? record.metadata.tags : [];
  return clamp01(tags.length * 0.03);
}

export function calculateFusionScore(record: MemoryRecord, semanticRelevance = 0.5): number {
  const recencyDecay = computeRecencyDecay(record.lastAccessed ?? record.updatedAt ?? record.createdAt);
  const reinforcement = record.reinforcement ?? 0.5;
  const priorityWeight = record.priorityWeight ?? 0.5;
  const layerWeight = record.layerWeight ?? LAYER_WEIGHTS[record.layer] ?? 0.5;
  const successCorrelation = record.successCorrelation ?? 0.5;
  const confidenceScore = record.confidenceScore ?? 0.5;
  const contradictionPenalty = record.contradictionPenalty ?? 0;
  const importanceBoost = readMetadataImportance(record) * 0.08;
  const tagBoost = readMetadataTagBoost(record);

  return clamp01(
    semanticRelevance * 0.3 +
    recencyDecay * 0.15 +
    reinforcement * 0.2 +
    priorityWeight * 0.15 +
    layerWeight * 0.05 +
    successCorrelation * 0.05 +
    confidenceScore * 0.03 +
    importanceBoost +
    tagBoost * 0.02 -
    contradictionPenalty * 0.02,
  );
}

export function computeRecencyDecay(timestamp: string): number {
  const date = new Date(timestamp);
  const days = Math.max(0, (Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
  return 1 / (1 + days * 0.1);
}

export function jaccardSimilarity(a: string, b: string): number {
  const tokenize = (text: string) => {
    const tokens = text.toLowerCase().split(/\W+/).filter(Boolean);
    const set: Record<string, boolean> = {};
    for (const token of tokens) {
      set[token] = true;
    }
    return set;
  };
  const sa = tokenize(a);
  const sb = tokenize(b);
  let intersectionCount = 0;
  const unionSet: Record<string, boolean> = {};
  for (const token in sa) {
    unionSet[token] = true;
    if (sb[token]) intersectionCount += 1;
  }
  for (const token in sb) {
    unionSet[token] = true;
  }
  const unionSize = Object.keys(unionSet).length;
  return unionSize === 0 ? 0 : intersectionCount / unionSize;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const dot = a.reduce((sum, v, i) => sum + v * (b[i] ?? 0), 0);
  const normA = Math.sqrt(a.reduce((sum, v) => sum + v * v, 0));
  const normB = Math.sqrt(b.reduce((sum, v) => sum + v * v, 0));
  return normA === 0 || normB === 0 ? 0 : dot / (normA * normB);
}

export function extractEntities(text: string): string[] {
  const matches = Array.from(new Set(text.match(/\b([A-Z][a-z0-9]+(?:\s+[A-Z][a-z0-9]+)*)\b/g) ?? []));
  return matches
    .map((entity) => entity.trim())
    .filter((entity) => entity.length > 2 && entity.length < 80);
}

export function semanticConflictScore(a: MemoryRecord, b: MemoryRecord): number {
  if (!a.embedding || !b.embedding) return 0;
  const similarity = cosineSimilarity(a.embedding, b.embedding);
  const overlap = jaccardSimilarity(a.content, b.content);
  const polarity = simplePolarityDistance(a.content, b.content);
  return similarity * 0.6 + overlap * 0.2 + polarity * 0.2;
}

function simplePolarityDistance(a: string, b: string): number {
  const negations = ['not', 'never', 'failed', 'failure', 'error', 'bug', 'avoid', 'stop', 'cancel'];
  const positives = ['success', 'succeeded', 'resolved', 'fixed', 'completed', 'pass'];
  const aScore = countWords(a.toLowerCase(), positives) - countWords(a.toLowerCase(), negations);
  const bScore = countWords(b.toLowerCase(), positives) - countWords(b.toLowerCase(), negations);
  return 1 - 1 / (1 + Math.abs(aScore - bScore));
}

function countWords(text: string, words: string[]): number {
  return words.reduce((count, word) => count + (text.split(word).length - 1), 0);
}

function normalizeEmbedding(embedding: number[]): number[] {
  const norm = Math.sqrt(embedding.reduce((sum, value) => sum + value * value, 0));
  return norm === 0 ? embedding : embedding.map((value) => value / norm);
}

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

export class PostgresMemoryAdapter implements MemoryAdapter {
  private initialized = false;

  constructor(private pool: Pool) {}

  async init(): Promise<void> {
    if (this.initialized) return;
    await this.pool.query(`
      CREATE EXTENSION IF NOT EXISTS vector;
      CREATE TABLE IF NOT EXISTS memory_entries (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        project_id TEXT,
        layer TEXT NOT NULL,
        content TEXT NOT NULL,
        embedding vector,
        metadata JSONB,
        source TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_accessed TIMESTAMPTZ,
        archived BOOLEAN NOT NULL DEFAULT FALSE,
        reinforcement DOUBLE PRECISION,
        priority_weight DOUBLE PRECISION,
        layer_weight DOUBLE PRECISION,
        contradiction_penalty DOUBLE PRECISION,
        contradiction_tags TEXT[],
        success_correlation DOUBLE PRECISION,
        confidence_score DOUBLE PRECISION,
        score DOUBLE PRECISION,
        truth_state TEXT DEFAULT 'unknown',
        conflict_score DOUBLE PRECISION DEFAULT 0,
        is_conflicted BOOLEAN DEFAULT FALSE,
        superseded_by TEXT,
        entity_ids TEXT[],
        cluster_id TEXT,
        cluster_summary TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_memory_user_layer ON memory_entries(user_id, layer);
      CREATE INDEX IF NOT EXISTS idx_memory_project ON memory_entries(project_id);
      CREATE INDEX IF NOT EXISTS idx_memory_updated_at ON memory_entries(updated_at);
      CREATE INDEX IF NOT EXISTS idx_memory_truth_state ON memory_entries(truth_state);
      CREATE TABLE IF NOT EXISTS memory_graph_edges (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL REFERENCES memory_entries(id) ON DELETE CASCADE,
        target_id TEXT NOT NULL REFERENCES memory_entries(id) ON DELETE CASCADE,
        relation TEXT NOT NULL,
        strength DOUBLE PRECISION NOT NULL DEFAULT 1.0,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_graph_source ON memory_graph_edges(source_id);
      CREATE INDEX IF NOT EXISTS idx_graph_target ON memory_graph_edges(target_id);
      CREATE TABLE IF NOT EXISTS memory_entities (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        canonical_form TEXT NOT NULL,
        aliases TEXT[],
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_entity_label ON memory_entities(canonical_form);
      CREATE TABLE IF NOT EXISTS memory_entity_links (
        memory_id TEXT NOT NULL REFERENCES memory_entries(id) ON DELETE CASCADE,
        entity_id TEXT NOT NULL REFERENCES memory_entities(id) ON DELETE CASCADE,
        PRIMARY KEY (memory_id, entity_id)
      );
      CREATE TABLE IF NOT EXISTS memory_clusters (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        layer TEXT NOT NULL,
        centroid vector,
        summary TEXT,
        member_count INTEGER NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS idx_cluster_user_layer ON memory_clusters(user_id, layer);
    `);
    this.initialized = true;
  }

  async put(record: MemoryRecord): Promise<void> {
    const embedding = record.embedding ? normalizeEmbedding(record.embedding) : await embedWithOpia(record.content).then(normalizeEmbedding);
    const vecLiteral = '[' + embedding.map((n) => Number(n)).join(',') + ']';
    const entityLabels = extractEntities(record.content);
    const entityIds = await this.upsertEntities(entityLabels);
    record.entityIds = entityIds;
    const clusterId = await this.assignCluster(record.userId, record.layer, embedding, record.content);
    record.clusterId = clusterId;
    record.clusterSummary = await this.getClusterSummary(clusterId);
    record.truthState = record.truthState ?? 'verified';
    record.conflictScore = record.conflictScore ?? 0;
    record.isConflicted = record.isConflicted ?? false;
    record.supersededBy = record.supersededBy ?? null;

    await this.pool.query(
      `INSERT INTO memory_entries (
        id, user_id, project_id, layer, content, embedding, metadata, source,
        created_at, updated_at, last_accessed, archived, reinforcement,
        priority_weight, layer_weight, contradiction_penalty, contradiction_tags,
        success_correlation, confidence_score, score, truth_state, conflict_score,
        is_conflicted, superseded_by, entity_ids, cluster_id, cluster_summary
      ) VALUES ($1,$2,$3,$4,$5,$6::vector,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27)
      ON CONFLICT (id) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        project_id = EXCLUDED.project_id,
        layer = EXCLUDED.layer,
        content = EXCLUDED.content,
        embedding = EXCLUDED.embedding,
        metadata = EXCLUDED.metadata,
        source = EXCLUDED.source,
        updated_at = EXCLUDED.updated_at,
        last_accessed = EXCLUDED.last_accessed,
        archived = EXCLUDED.archived,
        reinforcement = EXCLUDED.reinforcement,
        priority_weight = EXCLUDED.priority_weight,
        layer_weight = EXCLUDED.layer_weight,
        contradiction_penalty = EXCLUDED.contradiction_penalty,
        contradiction_tags = EXCLUDED.contradiction_tags,
        success_correlation = EXCLUDED.success_correlation,
        confidence_score = EXCLUDED.confidence_score,
        score = EXCLUDED.score,
        truth_state = EXCLUDED.truth_state,
        conflict_score = EXCLUDED.conflict_score,
        is_conflicted = EXCLUDED.is_conflicted,
        superseded_by = EXCLUDED.superseded_by,
        entity_ids = EXCLUDED.entity_ids,
        cluster_id = EXCLUDED.cluster_id,
        cluster_summary = EXCLUDED.cluster_summary;
      `,
      [
        record.id,
        record.userId,
        record.projectId,
        record.layer,
        record.content,
        vecLiteral,
        JSON.stringify(record.metadata ?? {}),
        record.source ?? 'postgres',
        record.createdAt,
        record.updatedAt,
        record.lastAccessed ?? null,
        record.archived ?? false,
        record.reinforcement ?? 0,
        record.priorityWeight ?? LAYER_WEIGHTS[record.layer],
        record.layerWeight ?? LAYER_WEIGHTS[record.layer],
        record.contradictionPenalty ?? 0,
        record.contradictionTags ?? [],
        record.successCorrelation ?? 0.5,
        record.confidenceScore ?? 0.5,
        record.score ?? 0,
        record.truthState,
        record.conflictScore,
        record.isConflicted,
        record.supersededBy,
        record.entityIds ?? [],
        record.clusterId,
        record.clusterSummary,
      ],
    );

    if (entityIds.length > 0) {
      await this.linkEntitiesToRecord(record.id, entityIds);
    }

    await this.detectAndLinkContradictions(record, embedding);
  }

  async query(userId: string, projectId: string | null, queryText: string | null, topK = 5): Promise<MemoryRecord[]> {
    if (!queryText) {
      const results = await this.pool.query(
        `SELECT * FROM memory_entries
         WHERE user_id = $1 AND ($2 IS NULL OR project_id = $2)
         ORDER BY updated_at DESC
         LIMIT $3`,
        [userId, projectId, topK],
      );
      return results.rows.map(this.rowToRecord);
    }

    const queryEmbedding = await embedWithOpia(queryText).then(normalizeEmbedding);
    const vector = '[' + queryEmbedding.map((n) => Number(n)).join(',') + ']';
    const semanticResults = await this.pool.query(
      `SELECT *, 1.0 - (embedding <#> $1::vector) AS semantic_score
       FROM memory_entries
       WHERE user_id = $2 AND ($3 IS NULL OR project_id = $3)
       ORDER BY embedding <#> $1::vector
       LIMIT $4`,
      [vector, userId, projectId, Math.max(topK * 2, 10)],
    );

    const primaryRecords: MemoryRecord[] = semanticResults.rows.map(this.rowToRecord);
    const neighborRecords = await this.expandGraphNeighbors(primaryRecords.slice(0, 5).map((record: MemoryRecord) => record.id), userId, projectId, 2);

    const combined = new Map<string, MemoryRecord>();
    for (const record of [...primaryRecords, ...neighborRecords]) {
      const existing = combined.get(record.id);
      if (!existing) {
        combined.set(record.id, record);
      } else if ((record.score ?? 0) > (existing.score ?? 0)) {
        combined.set(record.id, record);
      }
    }

    const results = Array.from(combined.values()).map((record) => {
      const semanticScore = cosineSimilarity(record.embedding ?? [], queryEmbedding);
      const recency = computeRecencyDecay(record.lastAccessed ?? record.updatedAt ?? record.createdAt);
      const graphBonus = (record.entityIds?.length ?? 0) * 0.02;
      const contradictionPenalty = (record.conflictScore ?? 0) * 0.1;
      record.score = Math.min(1, Math.max(0, semanticScore * 0.5 + recency * 0.2 + (record.reinforcement ?? 0) * 0.1 + graphBonus - contradictionPenalty));
      return record;
    });

    return results.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, topK);
  }

  async listAll(userId?: string, projectId?: string | null): Promise<MemoryRecord[]> {
    const conditions: string[] = [];
    const params: any[] = [];
    if (userId) {
      params.push(userId);
      conditions.push(`user_id = $${params.length}`);
    }
    if (projectId !== undefined) {
      params.push(projectId);
      conditions.push(`project_id = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const results = await this.pool.query(`SELECT * FROM memory_entries ${where}`, params);
    return results.rows.map(this.rowToRecord);
  }

  async delete(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM memory_entries WHERE id = $1`, [id]);
    await this.pool.query(`DELETE FROM memory_graph_edges WHERE source_id = $1 OR target_id = $1`, [id]);
  }

  async getNeighbors(id: string, relation?: GraphRelation, depth = 1): Promise<MemoryRecord[]> {
    const results: MemoryRecord[] = [];
    const visited = new Set<string>([id]);
    let frontier = [id];
    for (let hop = 0; hop < depth; hop += 1) {
      if (frontier.length === 0) break;
      const edgeQuery = relation
        ? `SELECT target_id FROM memory_graph_edges WHERE source_id = ANY($1::text[]) AND relation = $2`
        : `SELECT target_id FROM memory_graph_edges WHERE source_id = ANY($1::text[])`;
      const edgeParams: any[] = relation ? [frontier, relation] : [frontier];
      const edges = await this.pool.query(edgeQuery, edgeParams);
      frontier = [];
      for (const row of edges.rows) {
        if (!visited.has(row.target_id)) {
          visited.add(row.target_id);
          frontier.push(row.target_id);
        }
      }
      if (frontier.length === 0) break;
      const records = await this.pool.query(`SELECT * FROM memory_entries WHERE id = ANY($1::text[])`, [frontier]);
      for (const row of records.rows) {
        results.push(this.rowToRecord(row));
      }
    }
    return results;
  }

  async linkRecords(sourceId: string, targetId: string, relation: GraphRelation, strength = 1.0, metadata: Record<string, unknown> = {}): Promise<void> {
    await this.pool.query(
      `INSERT INTO memory_graph_edges (id, source_id, target_id, relation, strength, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [uuid(), sourceId, targetId, relation, strength, JSON.stringify(metadata)],
    );
  }

  private async upsertEntities(labels: string[]): Promise<string[]> {
    if (labels.length === 0) return [];
    const ids: string[] = [];
    for (const label of labels) {
      const canonicalForm = label.toLowerCase();
      const existing = await this.pool.query(`SELECT id FROM memory_entities WHERE canonical_form = $1`, [canonicalForm]);
      if (existing.rows.length > 0) {
        ids.push(existing.rows[0].id);
        continue;
      }
      const id = uuid();
      await this.pool.query(
        `INSERT INTO memory_entities (id, label, canonical_form, aliases)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (canonical_form) DO NOTHING`,
        [id, label, canonicalForm, [label]],
      );
      ids.push(id);
    }
    return ids;
  }

  private async linkEntitiesToRecord(memoryId: string, entityIds: string[]): Promise<void> {
    if (entityIds.length === 0) return;
    const queries = entityIds.map((entityId) =>
      this.pool.query(
        `INSERT INTO memory_entity_links (memory_id, entity_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [memoryId, entityId],
      ),
    );
    await Promise.all(queries);
  }

  private async assignCluster(userId: string, layer: string, embedding: number[], content: string): Promise<string> {
    const vector = '[' + embedding.map((n) => Number(n)).join(',') + ']';
    const nearby = await this.pool.query(
      `SELECT id, centroid FROM memory_clusters
       WHERE user_id = $1 AND layer = $2
       ORDER BY centroid <#> $3::vector
       LIMIT 1`,
      [userId, layer, vector],
    );
    if (nearby.rows.length > 0) {
      const best = nearby.rows[0];
      const centroid = Array.isArray(best.centroid) ? (best.centroid as number[]) : (JSON.parse(best.centroid ?? '[]') as number[]);
      const merged = centroid.map((value: number, index: number) => (value + embedding[index]) / 2);
      const centroidLiteral = '[' + merged.map((n: number) => Number(n)).join(',') + ']';
      await this.pool.query(
        `UPDATE memory_clusters
         SET centroid = $1::vector, member_count = member_count + 1, updated_at = now()
         WHERE id = $2`,
        [centroidLiteral, best.id],
      );
      return best.id;
    }
    const clusterId = uuid();
    await this.pool.query(
      `INSERT INTO memory_clusters (id, user_id, layer, centroid, summary)
       VALUES ($1,$2,$3,$4::vector,$5)`,
      [clusterId, userId, layer, vector, content.slice(0, 400)],
    );
    return clusterId;
  }

  private async getClusterSummary(clusterId: string | null): Promise<string | null> {
    if (!clusterId) return null;
    const result = await this.pool.query(`SELECT summary FROM memory_clusters WHERE id = $1`, [clusterId]);
    return result.rows[0]?.summary ?? null;
  }

  private async detectAndLinkContradictions(record: MemoryRecord, embedding: number[]): Promise<void> {
    const vector = '[' + embedding.map((n) => Number(n)).join(',') + ']';
    const candidates = await this.pool.query(
      `SELECT * FROM memory_entries
       WHERE user_id = $1 AND layer = $2 AND id != $3
         AND embedding IS NOT NULL
       ORDER BY embedding <#> $4::vector
       LIMIT 20`,
      [record.userId, record.layer, record.id, vector],
    );
    for (const row of candidates.rows) {
      const candidate = this.rowToRecord(row);
      const score = semanticConflictScore(record, candidate);
      if (score > 0.72) {
        const conflictScore = Math.min(1, score);
        await this.linkRecords(record.id, candidate.id, 'related_to', conflictScore, { reason: 'semantic similarity' });
        await this.linkRecords(record.id, candidate.id, 'superseded_by', conflictScore, { reason: 'contradiction' });
        await this.pool.query(
          `UPDATE memory_entries SET conflict_score = GREATEST(conflict_score, $1), is_conflicted = TRUE, truth_state = 'disputed'
           WHERE id = $2`,
          [conflictScore, candidate.id],
        );
        await this.pool.query(
          `UPDATE memory_entries SET conflict_score = GREATEST(conflict_score, $1), is_conflicted = TRUE, truth_state = 'disputed'
           WHERE id = $2`,
          [conflictScore, record.id],
        );
        if ((record.reinforcement ?? 0) > (candidate.reinforcement ?? 0)) {
          await this.pool.query(`UPDATE memory_entries SET superseded_by = $1 WHERE id = $2`, [record.id, candidate.id]);
        } else {
          await this.pool.query(`UPDATE memory_entries SET superseded_by = $1 WHERE id = $2`, [candidate.id, record.id]);
        }
      }
    }
  }

  private async expandGraphNeighbors(ids: string[], userId: string, projectId: string | null, depth: number): Promise<MemoryRecord[]> {
    if (ids.length === 0) return [];
    const edgeRows = await this.pool.query(
      `WITH RECURSIVE traverse AS (
         SELECT target_id, 1 AS hop FROM memory_graph_edges WHERE source_id = ANY($1::text[])
         UNION
         SELECT e.target_id, traverse.hop + 1 FROM memory_graph_edges e
         JOIN traverse ON e.source_id = traverse.target_id
         WHERE traverse.hop < $2
       ) SELECT DISTINCT target_id FROM traverse`,
      [ids, depth],
    );
    const targetIds = edgeRows.rows.map((row: any) => row.target_id).filter((target: string) => !ids.includes(target));
    if (targetIds.length === 0) return [];
    const rows = await this.pool.query(
      `SELECT * FROM memory_entries WHERE id = ANY($1::text[]) AND user_id = $2 AND ($3 IS NULL OR project_id = $3)`,
      [targetIds, userId, projectId],
    );
    return rows.rows.map(this.rowToRecord);
  }

  private rowToRecord(row: any): MemoryRecord {
    return {
      id: row.id,
      userId: row.user_id,
      projectId: row.project_id,
      layer: row.layer,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastAccessed: row.last_accessed ?? undefined,
      archived: row.archived ?? false,
      reinforcement: row.reinforcement,
      priorityWeight: row.priority_weight,
      layerWeight: row.layer_weight,
      contradictionPenalty: row.contradiction_penalty,
      contradictionTags: row.contradiction_tags,
      successCorrelation: row.success_correlation,
      confidenceScore: row.confidence_score,
      score: row.score,
      metadata: row.metadata,
      embedding: Array.isArray(row.embedding) ? row.embedding : typeof row.embedding === 'string' ? JSON.parse(row.embedding) : undefined,
      source: row.source,
      truthState: row.truth_state ?? 'unknown',
      conflictScore: row.conflict_score,
      isConflicted: row.is_conflicted,
      supersededBy: row.superseded_by,
      entityIds: row.entity_ids,
      clusterId: row.cluster_id,
      clusterSummary: row.cluster_summary,
    };
  }
}

export class JsonFileMemoryAdapter implements MemoryAdapter {
  private dataPath: string;
  private data: MemoryRecord[] = [];
  private initialized = false;

  constructor(dataDirectory: string, sourceName: string) {
    this.dataPath = path.resolve(dataDirectory, `${sourceName}-memory.json`);
  }

  async init(): Promise<void> {
    try {
      const raw = await fs.readFile(this.dataPath, 'utf-8');
      this.data = JSON.parse(raw) as MemoryRecord[];
    } catch {
      this.data = [];
      await fs.mkdir(path.dirname(this.dataPath), { recursive: true });
      await fs.writeFile(this.dataPath, JSON.stringify(this.data, null, 2), 'utf-8');
    }
    this.initialized = true;
  }

  async put(record: MemoryRecord): Promise<void> {
    if (!this.initialized) await this.init();
    const index = this.data.findIndex((item) => item.id === record.id);
    if (index >= 0) {
      this.data[index] = record;
    } else {
      this.data.push(record);
    }
    await fs.writeFile(this.dataPath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  async query(userId: string, projectId: string | null, queryText: string | null, topK = 5): Promise<MemoryRecord[]> {
    if (!this.initialized) await this.init();
    let filtered = this.data.filter((item) => item.userId === userId && (projectId === null || item.projectId === projectId));
    if (!queryText) {
      return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, topK);
    }
    const queryLower = queryText.toLowerCase();
    const scored = filtered
      .map((item) => ({ record: item, score: this.simpleSimilarity(queryLower, item.content.toLowerCase()) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((entry) => entry.record);
    return scored.length > 0 ? scored : filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, topK);
  }

  async listAll(userId?: string, projectId?: string | null): Promise<MemoryRecord[]> {
    if (!this.initialized) await this.init();
    return this.data.filter((item) => {
      if (userId && item.userId !== userId) return false;
      if (projectId !== undefined && item.projectId !== projectId) return false;
      return true;
    });
  }

  async delete(id: string): Promise<void> {
    if (!this.initialized) await this.init();
    this.data = this.data.filter((item) => item.id !== id);
    await fs.writeFile(this.dataPath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  async close(): Promise<void> {
    // No persistent connection to close.
  }

  private simpleSimilarity(query: string, target: string): number {
    const queryTokens = new Set(query.split(/\W+/).filter(Boolean));
    const targetTokens = target.split(/\W+/).filter(Boolean);
    const intersection = targetTokens.filter((token) => queryTokens.has(token)).length;
    return intersection / Math.max(queryTokens.size, 1);
  }
}

export class RedisMemoryAdapter implements MemoryAdapter {
  private fallback: JsonFileMemoryAdapter | null = null;

  constructor(
    private client: RedisClientType<any, any, any> | null,
    dataDir: string,
    sourceName: string,
    private layer: MemoryLayer,
  ) {
    if (!client) {
      this.fallback = new JsonFileMemoryAdapter(dataDir, sourceName);
    }
  }

  async init(): Promise<void> {
    if (this.client) {
      if (!this.client.isOpen) {
        await this.client.connect();
      }
    }
    if (this.fallback) {
      await this.fallback.init();
    }
  }

  private formatRecordKey(record: MemoryRecord): string {
    return `memory:${record.layer}:${record.id}`;
  }

  private formatLayerSet(): string {
    return `memory:ids:${this.layer}`;
  }

  private formatUserSet(userId: string): string {
    return `memory:user:${userId}:${this.layer}`;
  }

  private formatProjectSet(userId: string, projectId: string): string {
    return `memory:user:${userId}:project:${projectId}:${this.layer}`;
  }

  async put(record: MemoryRecord): Promise<void> {
    if (this.fallback) {
      return this.fallback.put(record);
    }
    const client = this.client;
    if (!client) {
      throw new Error('Redis client is not available');
    }
    const key = this.formatRecordKey(record);
    await client.set(key, JSON.stringify(record));
    await client.sAdd(this.formatLayerSet(), key);
    await client.zAdd(`memory:created:${this.layer}`, [{ score: new Date(record.createdAt).getTime(), value: key }]);
    await client.sAdd(this.formatUserSet(record.userId), key);
    if (record.projectId) {
      await client.sAdd(this.formatProjectSet(record.userId, record.projectId), key);
    }
  }

  async query(userId: string, projectId: string | null, queryText: string | null, topK = 5): Promise<MemoryRecord[]> {
    if (this.fallback) {
      return this.fallback.query(userId, projectId, queryText, topK);
    }
    const client = this.client;
    if (!client) {
      return [];
    }
    const userSet = this.formatUserSet(userId);
    let candidates: string[] = [];
    if (projectId) {
      candidates = await client.sInter([userSet, this.formatProjectSet(userId, projectId)]);
    }
    if (candidates.length === 0) {
      candidates = await client.sMembers(this.formatLayerSet());
    }
    if (candidates.length === 0) {
      return [];
    }
    const records = await Promise.all(candidates.map(async (key: string) => {
      const raw = await client.get(key);
      return raw ? (JSON.parse(raw) as MemoryRecord) : null;
    }));
    const filtered = records.filter(Boolean) as MemoryRecord[];
    if (!queryText) {
      return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, topK);
    }
    const queryLower = queryText.toLowerCase();
    const scored = filtered
      .map((item) => ({ record: item, score: this.simpleSimilarity(queryLower, item.content.toLowerCase()) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((entry) => entry.record);
    return scored.length > 0 ? scored : filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, topK);
  }

  async listAll(userId?: string, projectId?: string | null): Promise<MemoryRecord[]> {
    if (this.fallback) {
      return this.fallback.listAll?.(userId, projectId) ?? [];
    }
    const client = this.client;
    if (!client) {
      throw new Error('Redis client is not available');
    }
    const keys = await client.sMembers(this.formatLayerSet());
    const records = await Promise.all(keys.map(async (key: string) => {
      const raw = await client.get(key);
      return raw ? (JSON.parse(raw) as MemoryRecord) : null;
    }));
    return records.filter(Boolean) as MemoryRecord[];
  }

  async delete(id: string): Promise<void> {
    if (this.fallback) {
      return this.fallback.delete?.(id);
    }
    const client = this.client;
    if (!client) {
      throw new Error('Redis client is not available');
    }
    const keys = await client.keys(`memory:*:${id}`);
    for (const key of keys) {
      await client.del(key);
    }
  }

  private simpleSimilarity(query: string, target: string): number {
    const queryTokens = new Set(query.split(/\W+/).filter(Boolean));
    const targetTokens = target.split(/\W+/).filter(Boolean);
    const intersection = targetTokens.filter((token) => queryTokens.has(token)).length;
    return intersection / Math.max(queryTokens.size, 1);
  }
}

export class SQLiteMemoryAdapter implements MemoryAdapter {
  private db: any = null;
  private fallback: JsonFileMemoryAdapter;
  private sqlitePath: string;

  constructor(dataDirectory: string, sourceName: string, sqlitePath?: string) {
    this.fallback = new JsonFileMemoryAdapter(dataDirectory, sourceName);
    this.sqlitePath = sqlitePath ? path.resolve(sqlitePath) : path.resolve(dataDirectory, `${sourceName}.db`);
  }

  async init(): Promise<void> {
    try {
      // @ts-ignore: dynamic local dependency may not have type declarations in this environment
      const { default: Database } = await import('better-sqlite3');
      this.db = new Database(this.sqlitePath);
      this.db.exec(
        `CREATE TABLE IF NOT EXISTS world_state (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          project_id TEXT,
          layer TEXT NOT NULL,
          content TEXT NOT NULL,
          metadata TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          last_accessed TEXT,
          archived INTEGER NOT NULL DEFAULT 0,
          reinforcement REAL,
          priority_weight REAL,
          layer_weight REAL,
          contradiction_penalty REAL,
          contradiction_tags TEXT,
          success_correlation REAL,
          confidence_score REAL,
          score REAL
        );`,
      );
    } catch {
      await this.fallback.init();
    }
  }

  async put(record: MemoryRecord): Promise<void> {
    if (!this.db) {
      return this.fallback.put(record);
    }
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO world_state (
        id, user_id, project_id, layer, content, metadata, created_at, updated_at,
        last_accessed, archived, reinforcement, priority_weight, layer_weight,
        contradiction_penalty, contradiction_tags, success_correlation,
        confidence_score, score
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    stmt.run(
      record.id,
      record.userId,
      record.projectId,
      record.layer,
      record.content,
      JSON.stringify(record.metadata ?? {}),
      record.createdAt,
      record.updatedAt,
      record.lastAccessed ?? null,
      record.archived ? 1 : 0,
      record.reinforcement ?? 0,
      record.priorityWeight ?? LAYER_WEIGHTS[record.layer],
      record.layerWeight ?? LAYER_WEIGHTS[record.layer],
      record.contradictionPenalty ?? 0,
      JSON.stringify(record.contradictionTags ?? []),
      record.successCorrelation ?? 0.5,
      record.confidenceScore ?? 0.5,
      record.score ?? 0,
    );
  }

  async query(userId: string, projectId: string | null, queryText: string | null, topK = 5): Promise<MemoryRecord[]> {
    if (!this.db) {
      return this.fallback.query(userId, projectId, queryText, topK);
    }
    let stmt;
    if (!queryText) {
      stmt = this.db.prepare(
        `SELECT * FROM world_state
         WHERE user_id = ? AND (? IS NULL OR project_id = ?)
         ORDER BY created_at DESC
         LIMIT ?`,
      );
      return stmt.all(userId, projectId, projectId, topK).map(this.rowToRecord);
    }
    stmt = this.db.prepare(
      `SELECT * FROM world_state
       WHERE user_id = ? AND (? IS NULL OR project_id = ?)
         AND content LIKE '%' || ? || '%'
       ORDER BY created_at DESC
       LIMIT ?`,
    );
    return stmt.all(userId, projectId, projectId, queryText, topK).map(this.rowToRecord);
  }

  async listAll(userId?: string, projectId?: string | null): Promise<MemoryRecord[]> {
    if (!this.db) {
      return this.fallback.listAll(userId, projectId);
    }
    const conditions: string[] = [];
    const params: any[] = [];
    if (userId) {
      conditions.push('user_id = ?');
      params.push(userId);
    }
    if (projectId !== undefined) {
      conditions.push('project_id = ?');
      params.push(projectId);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const stmt = this.db.prepare(`SELECT * FROM world_state ${where}`);
    return stmt.all(...params).map(this.rowToRecord);
  }

  async delete(id: string): Promise<void> {
    if (!this.db) {
      await this.fallback.delete?.(id);
      return;
    }
    const stmt = this.db.prepare(`DELETE FROM world_state WHERE id = ?`);
    stmt.run(id);
  }

  private rowToRecord(row: any): MemoryRecord {
    return {
      id: row.id,
      userId: row.user_id,
      projectId: row.project_id,
      layer: row.layer,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastAccessed: row.last_accessed ?? undefined,
      archived: Boolean(row.archived),
      reinforcement: row.reinforcement,
      priorityWeight: row.priority_weight,
      layerWeight: row.layer_weight,
      contradictionPenalty: row.contradiction_penalty,
      contradictionTags: JSON.parse(row.contradiction_tags ?? '[]'),
      successCorrelation: row.success_correlation,
      confidenceScore: row.confidence_score,
      score: row.score,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
    };
  }
}

export class HybridMemoryAdapter implements MemoryAdapter {
  constructor(private primary: MemoryAdapter, private secondary: MemoryAdapter) {}

  async init(): Promise<void> {
    await this.primary.init();
    await this.secondary.init();
  }

  async put(record: MemoryRecord): Promise<void> {
    await Promise.all([this.primary.put(record), this.secondary.put(record)]);
  }

  async query(userId: string, projectId: string | null, queryText: string | null, topK = 5): Promise<MemoryRecord[]> {
    const primaryResults = await this.primary.query(userId, projectId, queryText, topK);
    if (primaryResults.length > 0) {
      return primaryResults;
    }
    return this.secondary.query(userId, projectId, queryText, topK);
  }

  async listAll(userId?: string, projectId?: string | null): Promise<MemoryRecord[]> {
    const primary = await this.primary.listAll?.(userId, projectId) ?? [];
    const secondary = await this.secondary.listAll?.(userId, projectId) ?? [];
    const map = new Map<string, MemoryRecord>();
    [...primary, ...secondary].forEach((record) => map.set(record.id, record));
    return Array.from(map.values());
  }

  async delete(id: string): Promise<void> {
    await Promise.all([this.primary.delete?.(id), this.secondary.delete?.(id)]);
  }
}
