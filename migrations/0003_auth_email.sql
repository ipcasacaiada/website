-- #0002 - confirmação de e-mail e recuperação de senha

ALTER TABLE users ADD COLUMN email_verified_at TEXT;

-- Contas criadas antes deste fluxo continuam podendo entrar.
UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL;

CREATE TABLE auth_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('email_confirmation', 'password_reset')),
  expires_at INTEGER NOT NULL,
  consumed_at TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX auth_tokens_user_purpose_idx ON auth_tokens (user_id, purpose, created_at);
CREATE INDEX auth_tokens_expires_at_idx ON auth_tokens (expires_at);
