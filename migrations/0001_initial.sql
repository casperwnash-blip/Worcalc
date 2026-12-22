-- WorkCalc Cloud Vaults: only client-encrypted payloads are stored here.
CREATE TABLE IF NOT EXISTS encrypted_vaults (
  vault_id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL,
  payload TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_encrypted_vaults_updated_at
  ON encrypted_vaults(updated_at);

-- Explicitly published, read-only decision receipts. These are public until expiry.
CREATE TABLE IF NOT EXISTS public_shares (
  slug TEXT PRIMARY KEY NOT NULL,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  view_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_public_shares_expiry
  ON public_shares(expires_at);
