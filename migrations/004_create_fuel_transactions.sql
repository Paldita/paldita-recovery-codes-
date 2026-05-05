-- 004_create_fuel_transactions.sql
CREATE TABLE IF NOT EXISTS fuel_transactions (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'reserved',
  idempotency_key TEXT,
  model TEXT,
  reservation_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fuel_transactions_user_idx ON fuel_transactions (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS fuel_transactions_idempotency_idx ON fuel_transactions (idempotency_key);
