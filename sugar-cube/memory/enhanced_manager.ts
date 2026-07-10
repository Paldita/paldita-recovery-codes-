/**
 * Enhanced Memory Manager with Claude Code-inspired 7-layer architecture
 * Features: AI-powered search, staleness warnings, dual-scope memory, auto-compaction
 */

import { EventEmitter } from 'events';
import { MemoryEntry, MemoryQuery, MemoryLayerConfig, MemoryScope, MemoryFreshness, TypedMemoryEntry, MemoryType, Signal } from './types.js';

export class EnhancedMemoryManager extends EventEmitter {
  private layers: Map<string, MemoryLayerConfig> = new Map();
  private entries: Map<string, TypedMemoryEntry> = new Map();
  private stalenessThreshold = 0.7; // 70% staleness triggers warning
  private compactionInterval = 3600000; // 1 hour

  constructor() {
    super();
    this.initializeLayers();
    this.startCompactionTimer();
  }

  private initializeLayers() {
    // 7-layer architecture inspired by Claude Code
    const layerConfigs: MemoryLayerConfig[] = [
      {
        name: 'ephemeral', // Short-term, session context
        capacity: 100,
        ttl: 3600000, // 1 hour
        compression: 'reactive',
        scope: 'project',
        searchable: false
      },
      {
        name: 'working', // Current task context
        capacity: 500,
        ttl: 86400000, // 24 hours
        compression: 'micro',
        scope: 'project',
        searchable: true
      },
      {
        name: 'procedural', // Learned procedures and patterns
        capacity: 1000,
        ttl: 604800000, // 7 days
        compression: 'trimmed',
        scope: 'user',
        searchable: true
      },
      {
        name: 'episodic', // Task and session history
        capacity: 2000,
        ttl: 2592000000, // 30 days
        compression: 'trimmed',
        scope: 'user',
        searchable: true
      },
      {
        name: 'semantic', // Domain knowledge and concepts
        capacity: 5000,
        ttl: 7776000000, // 90 days
        compression: 'trimmed',
        scope: 'user',
        searchable: true
      },
      {
        name: 'architectural', // System design and architecture
        capacity: 1000,
        ttl: 15552000000, // 180 days
        compression: 'none',
        scope: 'project',
        searchable: true
      },
      {
        name: 'wisdom', // Hard-won lessons and best practices
        capacity: 500,
        ttl: 31536000000, // 1 year
        compression: 'none',
        scope: 'user',
        searchable: true
      }
    ];

    layerConfigs.forEach(config => {
      this.layers.set(config.name, config);
    });
  }

  async store(entry: Omit<TypedMemoryEntry, 'id' | 'freshness'>): Promise<string> {
    const id = this.generateId();
    const freshness: MemoryFreshness = {
      created: Date.now(),
      lastAccessed: Date.now(),
      accessCount: 0,
      stalenessScore: 0
    };

    const fullEntry: TypedMemoryEntry = {
      ...entry,
      id,
      freshness
    };

    // Check layer capacity and evict if needed
    await this.enforceLayerCapacity(entry.layer);

    this.entries.set(id, fullEntry);

    // Emit storage signal
    this.emit('signal', {
      id: this.generateId(),
      type: 'memory_stored',
      payload: { entryId: id, layer: entry.layer, type: entry.type },
      source: 'memory-manager',
      timestamp: Date.now(),
      priority: 'low'
    } as Signal);

    return id;
  }

  async retrieve(query: MemoryQuery): Promise<TypedMemoryEntry[]> {
    let candidates = Array.from(this.entries.values());

    // Apply filters
    if (query.filters?.layers) {
      candidates = candidates.filter(e => query.filters!.layers!.includes(e.layer));
    }
    if (query.filters?.tags) {
      candidates = candidates.filter(e =>
        e.tags?.some(tag => query.filters!.tags!.includes(tag))
      );
    }
    if (query.filters?.scope) {
      candidates = candidates.filter(e => e.scope === query.filters!.scope);
    }
    if (query.filters?.since) {
      candidates = candidates.filter(e => e.timestamp >= query.filters!.since!);
    }
    if (query.filters?.until) {
      candidates = candidates.filter(e => e.timestamp <= query.filters!.until!);
    }
    if (query.filters?.minFreshness) {
      candidates = candidates.filter(e => e.freshness.stalenessScore < query.filters!.minFreshness!);
    }

    // Update access stats
    candidates.forEach(entry => {
      entry.freshness.lastAccessed = Date.now();
      entry.freshness.accessCount++;
      this.updateStaleness(entry);
    });

    // AI-powered search if enabled
    if (query.filters?.useAISearch) {
      candidates = await this.aiSearch(query.query, candidates);
    } else {
      // Simple text search
      candidates = candidates.filter(entry =>
        this.simpleTextMatch(query.query, entry.content as string)
      );
    }

    // Sort by relevance (score + freshness)
    candidates.sort((a, b) => {
      const scoreA = (a.score || 0) + (1 - a.freshness.stalenessScore);
      const scoreB = (b.score || 0) + (1 - b.freshness.stalenessScore);
      return scoreB - scoreA;
    });

    return candidates.slice(0, query.limit || 10);
  }

  private async aiSearch(query: string, candidates: TypedMemoryEntry[]): Promise<TypedMemoryEntry[]> {
    // Simplified AI search - in real implementation, use embeddings and vector search
    // For now, use enhanced text matching with semantic understanding
    return candidates.filter(entry => {
      const content = entry.content as string;
      // Check for semantic matches
      const semanticKeywords = this.extractSemanticKeywords(query);
      return semanticKeywords.some(keyword =>
        content.toLowerCase().includes(keyword.toLowerCase())
      );
    });
  }

  private simpleTextMatch(query: string, content: string): boolean {
    const queryWords = query.toLowerCase().split(/\s+/);
    const contentLower = content.toLowerCase();
    return queryWords.some(word => contentLower.includes(word));
  }

  private extractSemanticKeywords(query: string): string[] {
    // Basic semantic expansion - could be enhanced with NLP
    const expansions: Record<string, string[]> = {
      'error': ['exception', 'failure', 'bug', 'issue'],
      'fix': ['resolve', 'correct', 'patch', 'solution'],
      'test': ['testing', 'validation', 'check', 'verify'],
      'code': ['implementation', 'function', 'class', 'method']
    };

    const words = query.toLowerCase().split(/\s+/);
    const expanded = new Set(words);

    words.forEach(word => {
      if (expansions[word]) {
        expansions[word].forEach(exp => expanded.add(exp));
      }
    });

    return Array.from(expanded);
  }

  private updateStaleness(entry: TypedMemoryEntry) {
    const now = Date.now();
    const age = now - entry.freshness.created;
    const timeSinceAccess = now - entry.freshness.lastAccessed;

    // Staleness based on age and access patterns
    const ageFactor = Math.min(age / (30 * 24 * 60 * 60 * 1000), 1); // Max 30 days
    const accessFactor = Math.min(timeSinceAccess / (7 * 24 * 60 * 60 * 1000), 1); // Max 7 days
    const accessCountFactor = Math.max(0, 1 - (entry.freshness.accessCount / 10)); // Less stale if accessed more

    entry.freshness.stalenessScore = (ageFactor * 0.4 + accessFactor * 0.4 + accessCountFactor * 0.2);

    // Emit staleness warning if threshold exceeded
    if (entry.freshness.stalenessScore > this.stalenessThreshold) {
      this.emit('signal', {
        id: this.generateId(),
        type: 'staleness_warning',
        payload: { entryId: entry.id, stalenessScore: entry.freshness.stalenessScore },
        source: 'memory-manager',
        timestamp: now,
        priority: 'medium'
      } as Signal);
    }
  }

  private async enforceLayerCapacity(layerName: string) {
    const config = this.layers.get(layerName);
    if (!config) return;

    const layerEntries = Array.from(this.entries.values())
      .filter(e => e.layer === layerName)
      .sort((a, b) => b.freshness.lastAccessed - a.freshness.lastAccessed);

    if (layerEntries.length >= config.capacity) {
      // Remove least recently accessed entries
      const toRemove = layerEntries.slice(config.capacity - 1);
      toRemove.forEach(entry => {
        this.entries.delete(entry.id);
      });
    }
  }

  private startCompactionTimer() {
    setInterval(() => {
      this.compactLayers();
    }, this.compactionInterval);
  }

  private async compactLayers() {
    for (const [layerName, config] of this.layers) {
      if (config.compression === 'none') continue;

      const layerEntries = Array.from(this.entries.values())
        .filter(e => e.layer === layerName);

      // Apply compression strategy
      switch (config.compression) {
        case 'reactive':
          await this.compressReactive(layerEntries);
          break;
        case 'micro':
          await this.compressMicro(layerEntries);
          break;
        case 'trimmed':
          await this.compressTrimmed(layerEntries);
          break;
      }

      this.emit('signal', {
        id: this.generateId(),
        type: 'memory_compacted',
        payload: { layer: layerName, strategy: config.compression },
        source: 'memory-manager',
        timestamp: Date.now(),
        priority: 'low'
      } as Signal);
    }
  }

  private async compressReactive(entries: TypedMemoryEntry[]) {
    // Remove entries older than TTL
    const now = Date.now();
    const toRemove = entries.filter(e => now - e.timestamp > this.layers.get(e.layer)!.ttl);
    toRemove.forEach(entry => this.entries.delete(entry.id));
  }

  private async compressMicro(entries: TypedMemoryEntry[]) {
    // Compress similar entries
    const groups = new Map<string, TypedMemoryEntry[]>();
    entries.forEach(entry => {
      const key = this.generateSimilarityKey(entry);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(entry);
    });

    // Merge groups with multiple entries
    for (const [key, group] of groups) {
      if (group.length > 1) {
        // Keep the most recent, mark others for removal
        group.sort((a, b) => b.timestamp - a.timestamp);
        group.slice(1).forEach(entry => this.entries.delete(entry.id));
      }
    }
  }

  private async compressTrimmed(entries: TypedMemoryEntry[]) {
    // Aggressive compression: remove low-scoring stale entries
    const toRemove = entries.filter(e =>
      e.freshness.stalenessScore > 0.8 && (e.score || 0) < 0.5
    );
    toRemove.forEach(entry => this.entries.delete(entry.id));
  }

  private generateSimilarityKey(entry: TypedMemoryEntry): string {
    // Simple similarity based on type and first few words
    const content = (entry.content as string).slice(0, 50).toLowerCase();
    return `${entry.type}_${content.split(/\s+/).slice(0, 3).join('_')}`;
  }

  private generateId(): string {
    return `mem_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Public API methods
  async storeTyped(type: MemoryType, content: string, layer: string, scope: MemoryScope, tags?: string[]): Promise<string> {
    return this.store({
      type,
      content,
      layer,
      scope,
      timestamp: Date.now(),
      context: { requestId: 'system', timestamp: Date.now() },
      tags,
      aiSearchable: true
    });
  }

  async searchMemory(query: string, scope?: MemoryScope, useAI = false): Promise<TypedMemoryEntry[]> {
    return this.retrieve({
      query,
      filters: {
        scope,
        useAISearch: useAI,
        minFreshness: 0.5 // Filter out very stale memories
      }
    });
  }

  getStats() {
    const stats: Record<string, any> = {};
    for (const [layerName] of this.layers) {
      const layerEntries = Array.from(this.entries.values()).filter(e => e.layer === layerName);
      stats[layerName] = {
        count: layerEntries.length,
        avgStaleness: layerEntries.reduce((sum, e) => sum + e.freshness.stalenessScore, 0) / layerEntries.length || 0,
        avgAccessCount: layerEntries.reduce((sum, e) => sum + e.freshness.accessCount, 0) / layerEntries.length || 0
      };
    }
    return stats;
  }
}