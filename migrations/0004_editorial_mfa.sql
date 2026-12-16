-- #0010 - Pré-requisito de acesso editorial e segundo fator TOTP para boletins

-- Designação institucional explícita para contas com papel global `communication`.
-- Espelha a regra de ipcc_cms.editorial_assignments (section = 'institucional').
CREATE TABLE editorial_assignments (
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  section TEXT NOT NULL CHECK (section IN ('institucional')),
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
  granted_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT,
  PRIMARY KEY (user_id, section),
  CHECK (active = 0 OR revoked_at IS NULL)
);

CREATE INDEX editorial_assignments_active_idx
  ON editorial_assignments (section, active, user_id);

-- Fator TOTP real por usuário (segredo cifrado em repouso com AES-256-GCM).
CREATE TABLE editorial_mfa_factors (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'revoked')),
  secret_ciphertext TEXT NOT NULL,
  secret_iv TEXT NOT NULL,
  secret_version INTEGER NOT NULL DEFAULT 1 CHECK (secret_version >= 1),
  digits INTEGER NOT NULL DEFAULT 6 CHECK (digits = 6),
  period_seconds INTEGER NOT NULL DEFAULT 30 CHECK (period_seconds = 30),
  algorithm TEXT NOT NULL DEFAULT 'SHA1' CHECK (algorithm = 'SHA1'),
  last_used_step INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  verified_at TEXT,
  last_verified_at TEXT,
  revoked_at TEXT,
  CHECK (status <> 'verified' OR verified_at IS NOT NULL),
  CHECK (status <> 'revoked' OR revoked_at IS NOT NULL)
);

CREATE UNIQUE INDEX editorial_mfa_factors_one_verified_idx
  ON editorial_mfa_factors (user_id)
  WHERE status = 'verified';

CREATE UNIQUE INDEX editorial_mfa_factors_one_pending_idx
  ON editorial_mfa_factors (user_id)
  WHERE status = 'pending';

CREATE INDEX editorial_mfa_factors_user_status_idx
  ON editorial_mfa_factors (user_id, status);

-- Confirmação de segundo fator vinculada à sessão ativa em `sessions`.
-- A exclusão da sessão (logout, expiração ou reset de senha) invalida automaticamente a confirmação.
CREATE TABLE editorial_mfa_sessions (
  session_token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  factor_id TEXT NOT NULL REFERENCES editorial_mfa_factors(id) ON DELETE CASCADE,
  confirmed_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  CHECK (expires_at > confirmed_at)
);

CREATE INDEX editorial_mfa_sessions_user_idx
  ON editorial_mfa_sessions (user_id, expires_at);

-- Controle de tentativas excessivas e bloqueio temporário por usuário (não reinicia com nova sessão ou novo cadastro pendente).
CREATE TABLE editorial_mfa_rate_limits (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  window_started_at INTEGER NOT NULL,
  locked_until INTEGER,
  updated_at INTEGER NOT NULL
);
