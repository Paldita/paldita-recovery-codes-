-- Create extension and memory table for pgvector
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS memory_entries (
  id SERIAL PRIMARY KEY,
  content TEXT NOT NULL,
  embedding VECTOR(384),
  type TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
