/**
 * PostgreSQL Schema Setup for Sugar Cube
 * Fuel system, device binding, session management, audit logs
 */

export const SUGAR_CUBE_SCHEMA = `
-- User accounts with fuel balance
CREATE TABLE IF NOT EXISTS user_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(255) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  fuel_balance BIGINT NOT NULL DEFAULT 0,
  fuel_reserved BIGINT NOT NULL DEFAULT 0,
  subscription_tier VARCHAR(50) DEFAULT 'free',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Fuel audit log (append-only, never update/delete)
CREATE TABLE IF NOT EXISTS fuel_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_accounts(id),
  amount BIGINT NOT NULL,
  operation_type VARCHAR(50),
  status VARCHAR(50) DEFAULT 'pending',
  idempotency_key VARCHAR(255) UNIQUE,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fuel_audit_user ON fuel_audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_fuel_audit_idempotency ON fuel_audit_log(idempotency_key);

-- Device trust cards (6-factor fingerprinting)
CREATE TABLE IF NOT EXISTS device_trust_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_accounts(id),
  fingerprint VARCHAR(64) NOT NULL,
  trust_score INT DEFAULT 10,
  last_seen TIMESTAMP DEFAULT NOW(),
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_device_trust_user ON device_trust_cards(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_device_trust_fingerprint ON device_trust_cards(user_id, fingerprint);

-- Session tokens (JWT tracking + refresh tokens)
CREATE TABLE IF NOT EXISTS session_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_accounts(id),
  device_id UUID REFERENCES device_trust_cards(id),
  access_token_hash VARCHAR(64) NOT NULL UNIQUE,
  refresh_token_hash VARCHAR(64) NOT NULL UNIQUE,
  refresh_used BOOLEAN DEFAULT FALSE,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_session_tokens_user ON session_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_session_tokens_device ON session_tokens(device_id);

-- Revoked tokens blacklist
CREATE TABLE IF NOT EXISTS token_blacklist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  revoked_at TIMESTAMP DEFAULT NOW()
);

-- Security events (rate limits, auth failures, etc.)
CREATE TABLE IF NOT EXISTS security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type VARCHAR(50) NOT NULL,
  identifier VARCHAR(255) NOT NULL,
  ip_address INET,
  details JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_events_identifier ON security_events(identifier, created_at DESC);

-- Credentials (encrypted with AES-256-GCM)
CREATE TABLE IF NOT EXISTS user_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_accounts(id),
  credential_type VARCHAR(50),
  encrypted_value BYTEA NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credentials_user ON user_credentials(user_id);
`;

export async function setupSchema(pool: any): Promise<void> {
  try {
    await pool.query(SUGAR_CUBE_SCHEMA);
    console.log('✓ Sugar Cube schema initialized');
  } catch (err) {
    console.error('✗ Schema setup failed:', err);
    throw err;
  }
}
