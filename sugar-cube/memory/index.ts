import { Pool } from 'pg';
import dotenv from 'dotenv';
import { embedWithOpia } from '../providers/opia/index.js';
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://sugar:sugar@localhost:5432/sugarcube',
});

/**
 * Store a memory with semantic embedding. userId and projectId help scope queries.
 */
export async function storeMemory(userId: string, projectId: string | null, content: string) {
  const embedding = await embedWithOpia(content);
  const vecLiteral = '[' + embedding.map((n) => Number(n)).join(',') + ']';
  await pool.query(
    'INSERT INTO memory_entries (user_id, project_id, content, embedding, created_at) VALUES ($1, $2, $3, $4::vector, now())',
    [userId, projectId, content, vecLiteral]
  );
}

/**
 * Query top-k similar memories for a user/project using cosine distance.
 * Returns array of { id, content, score } where higher score == more similar.
 */
export async function getMemory(userId: string, projectId: string | null, queryText: string | null, topK = 5) {
  // If no query provided, return most recent entries
  if (!queryText) {
    const res = await pool.query(
      'SELECT id, content, 1.0 as score FROM memory_entries WHERE user_id=$1 AND ($2 IS NULL OR project_id=$2) ORDER BY created_at DESC LIMIT $3',
      [userId, projectId, topK]
    );
    return res.rows.map((r: any) => ({ id: r.id, content: r.content, score: Number(r.score) }));
  }

  const qEmbedding = await embedWithOpia(queryText);
  const qVec = '[' + qEmbedding.map((n) => Number(n)).join(',') + ']';

  // Use pgvector cosine distance operator (<#>) and order by ascending distance
  const res = await pool.query(
    `SELECT id, content, 1.0 - (embedding <#> $1::vector) AS score
     FROM memory_entries
     WHERE user_id = $2 AND ($3 IS NULL OR project_id = $3)
     ORDER BY embedding <#> $1::vector LIMIT $4`,
    [qVec, userId, projectId, topK]
  );

  return res.rows.map((r: any) => ({ id: r.id, content: r.content, score: Number(r.score) }));
}

/**
 * Create a memory system instance.
 */
export function createMemorySystem(pool: Pool, redis: any) {
  return {
    storeMemory,
    getMemory,
  };
}

export async function closePool() {
  await pool.end();
}
