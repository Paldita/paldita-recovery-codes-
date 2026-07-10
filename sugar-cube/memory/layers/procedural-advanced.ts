/**
 * Advanced Procedural Memory Layer - Integrated from Legacy
 * 
 * Stores learned procedures, skills, and operational knowledge.
 * Enables sequence learning and skill application.
 * 
 * Layer Weight: 0.72
 */

import type { Pool } from 'pg';

export interface ProcedureEntry {
  id: string;
  name: string;
  steps: Array<{
    order: number;
    action: string;
    condition?: string;
    params?: Record<string, any>;
  }>;
  preconditions?: string[];
  postconditions?: string[];
  context: Record<string, any>;
  successRate: number;
  lastExecuted?: Date;
  executionCount: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

export class ProceduralMemoryLayer {
  private pool: Pool | null = null;
  readonly name = 'procedural';
  readonly weight = 0.72;
  private procedures: Map<string, ProcedureEntry> = new Map();
  private readonly maxProcedures = 500;

  constructor(pool?: Pool) {
    if (pool) {
      this.pool = pool;
    }
  }

  /**
   * Determine if content should be stored as procedure
   */
  shouldStore(name: string, steps?: any[]): boolean {
    return Boolean(name && name.length > 3 && steps && steps.length > 0);
  }

  /**
   * Store procedural memory entry
   */
  async store(
    name: string,
    steps: Array<{ order: number; action: string; condition?: string; params?: Record<string, any> }>,
    preconditions?: string[],
    postconditions?: string[],
    context?: Record<string, any>
  ): Promise<ProcedureEntry> {
    const id = `procedure-${name.replace(/\s+/g, '-')}-${Date.now()}`;

    const entry: ProcedureEntry = {
      id,
      name,
      steps: steps.sort((a, b) => a.order - b.order),
      preconditions,
      postconditions,
      context: context || {},
      successRate: 0,
      executionCount: 0,
      tags: ['procedure', 'skill', 'sequence'],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.procedures.set(id, entry);

    // Maintain size limit
    if (this.procedures.size > this.maxProcedures) {
      const leastUsed = Array.from(this.procedures.entries())
        .sort((a, b) => a[1].executionCount - b[1].executionCount)
        .shift()?.[0];
      if (leastUsed) this.procedures.delete(leastUsed);
    }

    // Persist to database if available
    if (this.pool) {
      try {
        await this.pool.query(
          `INSERT INTO procedural_memory (id, name, steps, preconditions, postconditions, context, success_rate, execution_count, tags, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            id,
            name,
            JSON.stringify(steps),
            JSON.stringify(preconditions),
            JSON.stringify(postconditions),
            JSON.stringify(context),
            0,
            0,
            JSON.stringify(entry.tags),
            new Date(),
            new Date(),
          ]
        );
      } catch (err) {
        console.warn('Failed to persist procedural entry:', err);
      }
    }

    return entry;
  }

  /**
   * Execute a procedure
   */
  async execute(procedureName: string): Promise<boolean> {
    const procedure = Array.from(this.procedures.values()).find(p => p.name === procedureName);

    if (!procedure) {
      console.warn(`Procedure not found: ${procedureName}`);
      return false;
    }

    // Update execution metadata
    procedure.executionCount++;
    procedure.lastExecuted = new Date();
    procedure.updatedAt = new Date();

    // Return success (in real implementation, would execute actual steps)
    return true;
  }

  /**
   * Retrieve procedures matching query
   */
  async retrieve(query: string, limit = 10): Promise<ProcedureEntry[]> {
    const queryLower = query.toLowerCase();

    return Array.from(this.procedures.values())
      .filter(entry =>
        entry.name.toLowerCase().includes(queryLower) ||
        entry.tags.some(tag => tag.toLowerCase().includes(queryLower))
      )
      .sort((a, b) => b.executionCount - a.executionCount)
      .slice(0, limit);
  }

  /**
   * Retrieve procedure by name
   */
  async retrieveByName(name: string): Promise<ProcedureEntry | undefined> {
    return Array.from(this.procedures.values()).find(p => p.name === name);
  }

  /**
   * Update procedure success rate
   */
  async updateSuccessRate(procedureId: string, successful: boolean): Promise<void> {
    const procedure = this.procedures.get(procedureId);
    if (!procedure) return;

    const newCount = procedure.executionCount + 1;
    procedure.successRate = successful ? (procedure.successRate * (procedure.executionCount - 1) + 1) / procedure.executionCount : (procedure.successRate * (procedure.executionCount - 1)) / procedure.executionCount;
    procedure.updatedAt = new Date();

    // Update database if available
    if (this.pool) {
      try {
        await this.pool.query(
          `UPDATE procedural_memory SET success_rate = $1, updated_at = $2 WHERE id = $3`,
          [procedure.successRate, new Date(), procedureId]
        );
      } catch (err) {
        console.warn('Failed to update procedural entry success rate:', err);
      }
    }
  }

  /**
   * Get all procedures (for admin/debugging)
   */
  getAllEntries(): ProcedureEntry[] {
    return Array.from(this.procedures.values());
  }

  /**
   * Clear procedural memory
   */
  clear(): void {
    this.procedures.clear();
  }

  /**
   * Initialize database table if needed
   */
  async initializeDatabase(): Promise<void> {
    if (!this.pool) return;

    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS procedural_memory (
          id VARCHAR(255) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          steps JSONB NOT NULL,
          preconditions JSONB,
          postconditions JSONB,
          context JSONB,
          success_rate DECIMAL(3,2) DEFAULT 0,
          execution_count INTEGER DEFAULT 0,
          last_executed TIMESTAMP,
          tags JSONB,
          created_at TIMESTAMP NOT NULL,
          updated_at TIMESTAMP NOT NULL,
          INDEX idx_name (name),
          INDEX idx_execution_count (execution_count),
          INDEX idx_success_rate (success_rate)
        )
      `);
    } catch (err) {
      console.warn('Failed to create procedural_memory table:', err);
    }
  }
}
