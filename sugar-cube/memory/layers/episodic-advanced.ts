/**
 * Advanced Episodic Memory Layer - Integrated from Legacy
 * 
 * Stores distinct experiences/events with timeline semantics.
 * Events are indexed by participants, locations, and temporal relationships.
 * 
 * Layer Weight: 0.65
 */

import type { Pool } from 'pg';

export interface EpisodeEntry {
  id: string;
  event: string;
  participants?: string[];
  location?: string;
  timestamp: Date;
  duration?: number;
  context: Record<string, any>;
  tags: string[];
  accessCount: number;
  lastAccessed: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class EpisodicMemoryLayer {
  private pool: Pool | null = null;
  readonly name = 'episodic';
  readonly weight = 0.65;
  private events: Map<string, EpisodeEntry> = new Map();
  private readonly maxEntries = 200;

  constructor(pool?: Pool) {
    if (pool) {
      this.pool = pool;
    }
  }

  /**
   * Determine if content should be stored in episodic layer
   */
  shouldStore(event: string, participants?: string[]): boolean {
    return Boolean(event && event.length > 10);
  }

  /**
   * Store episodic memory entry
   */
  async store(
    event: string,
    participants?: string[],
    location?: string,
    duration?: number,
    context?: Record<string, any>
  ): Promise<EpisodeEntry> {
    const id = `episodic-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    
    const entry: EpisodeEntry = {
      id,
      event,
      participants,
      location,
      timestamp: new Date(),
      duration,
      context: context || {},
      tags: ['event', 'experience'],
      accessCount: 1,
      lastAccessed: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Store in memory
    this.events.set(id, entry);

    // Maintain size limit
    if (this.events.size > this.maxEntries) {
      const oldestKey = Array.from(this.events.entries())
        .sort((a, b) => a[1].lastAccessed.getTime() - b[1].lastAccessed.getTime())
        .shift()?.[0];
      if (oldestKey) this.events.delete(oldestKey);
    }

    // Persist to database if available
    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO episodic_memory (id, event, participants, location, timestamp, duration, context, tags, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [id, event, JSON.stringify(participants), location, new Date(), duration, JSON.stringify(context), JSON.stringify(entry.tags), new Date(), new Date()]
        );
      } catch (err) {
        console.warn('Failed to persist episodic entry:', err);
      }
    }

    return entry;
  }

  /**
   * Retrieve episodic memories matching query
   */
  async retrieve(query: string, limit = 10): Promise<EpisodeEntry[]> {
    const queryLower = query.toLowerCase();

    const results = Array.from(this.events.values()).filter(entry =>
      entry.event.toLowerCase().includes(queryLower) ||
      entry.participants?.some(p => p.toLowerCase().includes(queryLower)) ||
      entry.location?.toLowerCase().includes(queryLower)
    );

    // Update access counts
    results.forEach(r => {
      r.accessCount++;
      r.lastAccessed = new Date();
    });

    return results.slice(0, limit);
  }

  /**
   * Retrieve episodic memories by participant
   */
  async retrieveByParticipant(participant: string, limit = 10): Promise<EpisodeEntry[]> {
    return Array.from(this.events.values())
      .filter(entry => entry.participants?.includes(participant))
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Retrieve episodic memories by location
   */
  async retrieveByLocation(location: string, limit = 10): Promise<EpisodeEntry[]> {
    return Array.from(this.events.values())
      .filter(entry => entry.location === location)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Retrieve episodic memories within time range
   */
  async retrieveByTimeRange(startTime: Date, endTime: Date, limit = 10): Promise<EpisodeEntry[]> {
    return Array.from(this.events.values())
      .filter(entry => entry.timestamp >= startTime && entry.timestamp <= endTime)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Get all episodic memories (for admin/debugging)
   */
  getAllEntries(): EpisodeEntry[] {
    return Array.from(this.events.values());
  }

  /**
   * Clear episodic memory
   */
  clear(): void {
    this.events.clear();
  }

  /**
   * Initialize database table if needed
   */
  async initializeDatabase(): Promise<void> {
    if (!this.pool) return;

    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS episodic_memory (
          id VARCHAR(255) PRIMARY KEY,
          event TEXT NOT NULL,
          participants JSONB,
          location VARCHAR(255),
          timestamp TIMESTAMP NOT NULL,
          duration INTEGER,
          context JSONB,
          tags JSONB,
          access_count INTEGER DEFAULT 1,
          last_accessed TIMESTAMP,
          created_at TIMESTAMP NOT NULL,
          updated_at TIMESTAMP NOT NULL,
          INDEX idx_event (event),
          INDEX idx_timestamp (timestamp),
          INDEX idx_location (location)
        )
      `);
    } catch (err) {
      console.warn('Failed to create episodic_memory table:', err);
    }
  }
}
