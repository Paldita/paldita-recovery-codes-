-- 005_create_fuel_audit_log.sql
CREATE TABLE IF NOT EXISTS fuel_audit_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  reason TEXT NOT NULL,
  tx_id BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- enable row level security for this table (policy to be added by DB admin)
ALTER TABLE IF EXISTS fuel_audit_logs ENABLE ROW LEVEL SECURITY;
