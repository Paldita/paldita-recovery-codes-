export interface VectorDocument {
  id: string;
  content: string;
  metadata?: Record<string, unknown>;
  createdAt?: string;
}

export interface VectorSearchResult extends VectorDocument {
  score: number;
}

export interface VectorMemoryAdapter {
  initialize(): Promise<void>;
  upsert(document: VectorDocument): Promise<void>;
  search(query: string, limit?: number): Promise<VectorSearchResult[]>;
  delete(id: string): Promise<void>;
  list(): Promise<VectorDocument[]>;
}

interface SqliteRow {
  id: string;
  content: string;
  metadata: string | null;
  created_at: string | null;
}

export interface SQLiteVectorAdapterOptions {
  filePath?: string;
}

export class SQLiteVectorAdapter implements VectorMemoryAdapter {
  private db: any;
  private readonly filePath: string;

  constructor(options: SQLiteVectorAdapterOptions = {}) {
    this.filePath = options.filePath ?? '.sugar/vector-memory.sqlite';
  }

  async initialize(): Promise<void> {
    if (this.db) return;

    try {
      const sqlite3 = await import('better-sqlite3');
      const DatabaseCtor = (sqlite3 as any).default ?? sqlite3;
      this.db = new DatabaseCtor(this.filePath);
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS vector_documents (
          id TEXT PRIMARY KEY,
          content TEXT NOT NULL,
          metadata TEXT,
          created_at TEXT NOT NULL
        );
      `);
    } catch (error) {
      this.db = null;
      console.warn('SQLite vector adapter falling back to in-memory mode:', error);
    }
  }

  async upsert(document: VectorDocument): Promise<void> {
    await this.initialize();
    const payload = {
      id: document.id,
      content: document.content,
      metadata: document.metadata ? JSON.stringify(document.metadata) : null,
      created_at: document.createdAt ?? new Date().toISOString(),
    };

    if (!this.db) {
      this.inMemoryStore.set(payload.id, { ...document, createdAt: payload.created_at });
      return;
    }

    this.db.prepare(`
      INSERT INTO vector_documents(id, content, metadata, created_at)
      VALUES (@id, @content, @metadata, @created_at)
      ON CONFLICT(id) DO UPDATE SET
        content = excluded.content,
        metadata = excluded.metadata,
        created_at = excluded.created_at
    `).run(payload);
  }

  async search(query: string, limit = 5): Promise<VectorSearchResult[]> {
    await this.initialize();
    const tokens = this.tokenize(query);
    if (!tokens.length) {
      return this.list().then((docs) => docs.slice(0, limit).map((doc) => ({ ...doc, score: 0 })));
    }

    if (!this.db) {
      return Array.from(this.inMemoryStore.values())
        .map((doc) => ({ ...doc, score: this.scoreText(query, doc.content) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    }

    const rows = this.db.prepare('SELECT id, content, metadata, created_at FROM vector_documents').all() as SqliteRow[];
    return rows
      .map((row) => ({
        id: row.id,
        content: row.content,
        metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
        createdAt: row.created_at ?? undefined,
        score: this.scoreText(query, row.content),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async delete(id: string): Promise<void> {
    await this.initialize();
    if (!this.db) {
      this.inMemoryStore.delete(id);
      return;
    }
    this.db.prepare('DELETE FROM vector_documents WHERE id = ?').run(id);
  }

  async list(): Promise<VectorDocument[]> {
    await this.initialize();
    if (!this.db) {
      return Array.from(this.inMemoryStore.values());
    }
    const rows = this.db.prepare('SELECT id, content, metadata, created_at FROM vector_documents ORDER BY created_at').all() as SqliteRow[];
    return rows.map((row) => ({
      id: row.id,
      content: row.content,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
      createdAt: row.created_at ?? undefined,
    }));
  }

  private readonly inMemoryStore = new Map<string, VectorDocument>();

  private tokenize(text: string): string[] {
    return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(Boolean);
  }

  private scoreText(query: string, text: string): number {
    const qTokens = this.tokenize(query);
    const tTokens = this.tokenize(text);
    if (!qTokens.length || !tTokens.length) return 0;
    const overlap = qTokens.filter((token) => tTokens.includes(token)).length;
    return overlap / Math.max(qTokens.length, 1);
  }
}

export function createVectorMemoryAdapter(options?: SQLiteVectorAdapterOptions): VectorMemoryAdapter {
  return new SQLiteVectorAdapter(options);
}
