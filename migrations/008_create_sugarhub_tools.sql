-- 008_create_sugarhub_tools.sql
CREATE TABLE IF NOT EXISTS sugarhub_tools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  code_hash TEXT,
  signature TEXT,
  security_score NUMERIC DEFAULT 0,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sugarhub_tools_creator_idx ON sugarhub_tools (creator_id);
