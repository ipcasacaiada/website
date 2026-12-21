import type { ActiveSessionContext } from "../auth.ts";
import {
  EditorialMfaConfigError,
  decryptTotpSecret,
  encryptTotpSecret,
  isEncryptionKeyConfigured,
} from "./crypto.ts";
import {
  TOTP_DIGITS,
  TOTP_PERIOD_SECONDS,
  TOTP_WINDOW_STEPS,
  buildOtpAuthUri,
  encodeBase32,
  generateTotpSecret,
  verifyTotp,
} from "./totp.ts";

export const EDITORIAL_MFA_ISSUER = "IP Casa Caiada";
export const EDITORIAL_MFA_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const EDITORIAL_MFA_MAX_FAILED_ATTEMPTS = 5;
export const EDITORIAL_MFA_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
export const EDITORIAL_MFA_LOCKOUT_MS = 15 * 60 * 1000;

export type EditorialMfaScope = "bulletins" | "pastoral";

export interface PastoralEditorialCapabilities {
  canEdit: true;
  canPublish: boolean;
  canWithdraw: boolean;
}

export type EditorialMfaStatus =
  | { status: "unauthenticated" }
  | { status: "not_eligible" }
  | { status: "misconfigured" }
  | { status: "verified"; expiresAt: number }
  | { status: "needs_enrollment"; lockedUntil: number | null }
  | { status: "needs_verification"; lockedUntil: number | null };

export type BulletinEditorAccessCheck =
  | { ok: true; userId: string }
  | {
      ok: false;
      status: 401 | 403;
      code: "unauthenticated" | "forbidden" | "mfa_required" | "misconfigured";
      message: string;
    };

export type PastoralEditorAccessCheck =
  | { ok: true; userId: string; capabilities: PastoralEditorialCapabilities }
  | {
      ok: false;
      status: 401 | 403;
      code: "unauthenticated" | "forbidden" | "mfa_required" | "misconfigured";
      message: string;
    };

export type EditorialMfaEnrollmentResult =
  | {
      ok: true;
      factorId: string;
      secretBase32: string;
      otpauthUri: string;
      issuer: string;
      accountName: string;
    }
  | {
      ok: false;
      code: "unauthenticated" | "forbidden" | "misconfigured" | "already_enrolled" | "locked";
      error: string;
      lockedUntil?: number;
    };

export type EditorialMfaVerifyResult =
  | {
      ok: true;
      confirmedAt: number;
      expiresAt: number;
      enrolledNow: boolean;
    }
  | {
      ok: false;
      code:
        | "unauthenticated"
        | "forbidden"
        | "misconfigured"
        | "not_enrolled"
        | "invalid_code"
        | "locked"
        | "unavailable";
      error: string;
      lockedUntil?: number;
    };

interface FactorRow {
  id: string;
  user_id: string;
  status: "pending" | "verified" | "revoked";
  secret_ciphertext: string;
  secret_iv: string;
  secret_version: number;
  digits: number;
  period_seconds: number;
  last_used_step: number | null;
}

interface VerifiedSessionRow {
  factor_id: string;
  confirmed_at: number;
  expires_at: number;
}

async function writeAuditLog(
  db: D1Database,
  actorId: string,
  action: string,
  entityId: string | null,
  metadata: Record<string, string | number | boolean | null>,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
       VALUES (?, ?, 'editorial_mfa', ?, ?)`,
    )
    .bind(actorId, action, entityId, JSON.stringify(metadata))
    .run();
}

async function readLiveSessionRow(
  db: D1Database,
  session: ActiveSessionContext,
  nowMs: number,
): Promise<{ user_id: string; expires_at: number } | null> {
  const row = await db
    .prepare(
      `SELECT s.user_id, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN profiles p ON p.id = u.id
       WHERE s.token_hash = ?
         AND s.user_id = ?
         AND s.expires_at > ?
         AND u.active = 1
         AND u.email_verified_at IS NOT NULL
         AND p.active = 1
       LIMIT 1`,
    )
    .bind(session.tokenHash, session.userId, nowMs)
    .first<{ user_id: string; expires_at: number }>();

  return row ?? null;
}

/**
 * Regra institucional efetiva para editores de boletins (espelhada de ipcc_cms.permissions / 0030_bulletins):
 * - Conta ativa com e-mail confirmado e perfil ativo.
 * - Papel global (scope_type IS NULL AND scope_id IS NULL, active = 1):
 *   - `admin`, OU
 *   - `pastor`, OU
 *   - `communication` com designação ativa em `editorial_assignments` (`section = 'institucional'`, `active = 1`, `revoked_at IS NULL`).
 * - Nega por padrão todos os demais papéis (`elder`, `deacon`, `member`, `visitor`, líderes de escopo, etc.).
 */
export async function isEligibleBulletinEditor(db: D1Database, userId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS allowed
       FROM users u
       JOIN profiles p ON p.id = u.id
       WHERE u.id = ?
         AND u.active = 1
         AND u.email_verified_at IS NOT NULL
         AND p.active = 1
         AND (
           EXISTS (
             SELECT 1
             FROM user_roles ur
             WHERE ur.user_id = u.id
               AND ur.active = 1
               AND ur.scope_type IS NULL
               AND ur.scope_id IS NULL
               AND ur.role IN ('admin', 'pastor')
           )
           OR (
             EXISTS (
               SELECT 1
               FROM user_roles ur
               WHERE ur.user_id = u.id
                 AND ur.active = 1
                 AND ur.scope_type IS NULL
                 AND ur.scope_id IS NULL
                 AND ur.role = 'communication'
             )
             AND EXISTS (
               SELECT 1
               FROM editorial_assignments ea
               WHERE ea.user_id = u.id
                 AND ea.section = 'institucional'
                 AND ea.active = 1
                 AND ea.revoked_at IS NULL
             )
           )
         )
       LIMIT 1`,
    )
    .bind(userId)
    .first<{ allowed: number }>();

  return row?.allowed === 1;
}

/**
 * Regra pastoral efetiva para editores de devocionais e estudos (espelhada de ipcc_cms.permissions / 0024 + 0038):
 * - Conta ativa com e-mail confirmado e perfil ativo.
 * - Papel global (scope_type IS NULL AND scope_id IS NULL, active = 1):
 *   - `admin` ou `pastor`: pode editar, publicar e retirar todos os textos pastorais.
 *   - `elder` (presbítero): pode criar e editar apenas os próprios rascunhos/itens (nunca publicar/retirar e continua proibido de Boletins).
 * - `communication` (mesmo com designação institucional ativa) NÃO recebe privilégios pastorais.
 * - Nega por padrão todos os demais papéis (`deacon`, `member`, `visitor`, papéis com escopo, etc.).
 */
export async function getPastoralEditorCapabilities(
  db: D1Database,
  userId: string,
): Promise<PastoralEditorialCapabilities | null> {
  const row = await db
    .prepare(
      `SELECT
         EXISTS (
           SELECT 1
           FROM user_roles ur
           WHERE ur.user_id = u.id
             AND ur.active = 1
             AND ur.scope_type IS NULL
             AND ur.scope_id IS NULL
             AND ur.role IN ('admin', 'pastor')
         ) AS is_publisher,
         EXISTS (
           SELECT 1
           FROM user_roles ur
           WHERE ur.user_id = u.id
             AND ur.active = 1
             AND ur.scope_type IS NULL
             AND ur.scope_id IS NULL
             AND ur.role = 'elder'
         ) AS is_elder
       FROM users u
       JOIN profiles p ON p.id = u.id
       WHERE u.id = ?
         AND u.active = 1
         AND u.email_verified_at IS NOT NULL
         AND p.active = 1
       LIMIT 1`,
    )
    .bind(userId)
    .first<{ is_publisher: number; is_elder: number }>();

  if (!row) return null;
  if (row.is_publisher === 1) {
    return { canEdit: true, canPublish: true, canWithdraw: true };
  }
  if (row.is_elder === 1) {
    return { canEdit: true, canPublish: false, canWithdraw: false };
  }
  return null;
}

export async function isEligiblePastoralEditor(db: D1Database, userId: string): Promise<boolean> {
  return (await getPastoralEditorCapabilities(db, userId)) !== null;
}

export async function isEligibleEditorialScope(
  db: D1Database,
  userId: string,
  scope: EditorialMfaScope,
): Promise<boolean> {
  if (scope === "pastoral") {
    return isEligiblePastoralEditor(db, userId);
  }
  return isEligibleBulletinEditor(db, userId);
}

async function readActiveLockout(
  db: D1Database,
  userId: string,
  nowMs: number,
): Promise<number | null> {
  const row = await db
    .prepare("SELECT locked_until FROM editorial_mfa_rate_limits WHERE user_id = ?")
    .bind(userId)
    .first<{ locked_until: number | null }>();

  if (!row || row.locked_until === null || row.locked_until <= nowMs) {
    return null;
  }

  return row.locked_until;
}

async function recordFailedAttempt(
  db: D1Database,
  userId: string,
  nowMs: number,
): Promise<{ lockedUntil: number | null; failedAttempts: number }> {
  // D1 serializa cada escrita. Calculamos o contador e a janela na mesma instrução.
  const row = await db
    .prepare(
      `INSERT INTO editorial_mfa_rate_limits (user_id, failed_attempts, window_started_at, locked_until, updated_at)
       VALUES (?, 1, ?, NULL, ?)
       ON CONFLICT (user_id) DO UPDATE SET
         failed_attempts = CASE
           WHEN locked_until > excluded.updated_at THEN failed_attempts
           WHEN window_started_at <= excluded.updated_at - ${EDITORIAL_MFA_ATTEMPT_WINDOW_MS} THEN 1
           ELSE failed_attempts + 1 END,
         window_started_at = CASE
           WHEN window_started_at <= excluded.updated_at - ${EDITORIAL_MFA_ATTEMPT_WINDOW_MS} AND COALESCE(locked_until, 0) <= excluded.updated_at THEN excluded.updated_at
           ELSE window_started_at END,
         locked_until = CASE
           WHEN locked_until > excluded.updated_at THEN locked_until
           WHEN window_started_at <= excluded.updated_at - ${EDITORIAL_MFA_ATTEMPT_WINDOW_MS} THEN NULL
           WHEN failed_attempts + 1 >= ${EDITORIAL_MFA_MAX_FAILED_ATTEMPTS} THEN excluded.updated_at + ${EDITORIAL_MFA_LOCKOUT_MS}
           ELSE NULL END,
         updated_at = excluded.updated_at
       RETURNING locked_until, failed_attempts`,
    )
    .bind(userId, nowMs, nowMs)
    .first<{ locked_until: number | null; failed_attempts: number }>();
  if (!row) throw new Error("Falha ao registrar a tentativa de verificação.");
  return { lockedUntil: row.locked_until, failedAttempts: row.failed_attempts };
}

async function readVerifiedMfaSession(
  db: D1Database,
  sessionTokenHash: string,
  userId: string,
  nowMs: number,
): Promise<VerifiedSessionRow | null> {
  const row = await db
    .prepare(
      `SELECT ms.factor_id, ms.confirmed_at, ms.expires_at
       FROM editorial_mfa_sessions ms
       JOIN editorial_mfa_factors mf ON mf.id = ms.factor_id
       WHERE ms.session_token_hash = ?
         AND ms.user_id = ?
         AND mf.user_id = ?
         AND mf.status = 'verified'
         AND mf.revoked_at IS NULL
         AND ms.revoked_at IS NULL
         AND ms.confirmed_at <= ?
         AND ms.expires_at > ?
       LIMIT 1`,
    )
    .bind(sessionTokenHash, userId, userId, nowMs, nowMs)
    .first<VerifiedSessionRow>();

  return row ?? null;
}

export async function checkBulletinEditorAccess(
  db: D1Database,
  session: ActiveSessionContext | null,
  encryptionKey: string | undefined,
  nowMs = Date.now(),
): Promise<BulletinEditorAccessCheck> {
  if (!session) {
    return {
      ok: false,
      status: 401,
      code: "unauthenticated",
      message: "Autenticação obrigatória.",
    };
  }

  const liveSession = await readLiveSessionRow(db, session, nowMs);
  if (!liveSession) {
    return {
      ok: false,
      status: 401,
      code: "unauthenticated",
      message: "Sessão inválida ou expirada.",
    };
  }

  const eligible = await isEligibleBulletinEditor(db, session.userId);
  if (!eligible) {
    return {
      ok: false,
      status: 403,
      code: "forbidden",
      message: "Sem permissão para editar boletins.",
    };
  }

  if (!isEncryptionKeyConfigured(encryptionKey)) {
    return {
      ok: false,
      status: 403,
      code: "misconfigured",
      message: "Verificação editorial em duas etapas indisponível.",
    };
  }

  const mfaSession = await readVerifiedMfaSession(db, session.tokenHash, session.userId, nowMs);
  if (!mfaSession) {
    return {
      ok: false,
      status: 403,
      code: "mfa_required",
      message: "Confirmação em duas etapas obrigatória para esta sessão.",
    };
  }

  return { ok: true, userId: session.userId };
}

export async function checkPastoralEditorAccess(
  db: D1Database,
  session: ActiveSessionContext | null,
  encryptionKey: string | undefined,
  nowMs = Date.now(),
): Promise<PastoralEditorAccessCheck> {
  if (!session) {
    return {
      ok: false,
      status: 401,
      code: "unauthenticated",
      message: "Autenticação obrigatória.",
    };
  }

  const liveSession = await readLiveSessionRow(db, session, nowMs);
  if (!liveSession) {
    return {
      ok: false,
      status: 401,
      code: "unauthenticated",
      message: "Sessão inválida ou expirada.",
    };
  }

  const capabilities = await getPastoralEditorCapabilities(db, session.userId);
  if (!capabilities) {
    return {
      ok: false,
      status: 403,
      code: "forbidden",
      message: "Sem permissão para editar devocionais e estudos.",
    };
  }

  if (!isEncryptionKeyConfigured(encryptionKey)) {
    return {
      ok: false,
      status: 403,
      code: "misconfigured",
      message: "Verificação editorial em duas etapas indisponível.",
    };
  }

  const mfaSession = await readVerifiedMfaSession(db, session.tokenHash, session.userId, nowMs);
  if (!mfaSession) {
    return {
      ok: false,
      status: 403,
      code: "mfa_required",
      message: "Confirmação em duas etapas obrigatória para esta sessão.",
    };
  }

  return { ok: true, userId: session.userId, capabilities };
}

export async function getEditorialMfaStatus(
  db: D1Database,
  session: ActiveSessionContext | null,
  encryptionKey: string | undefined,
  nowMs = Date.now(),
  scope: EditorialMfaScope = "bulletins",
): Promise<EditorialMfaStatus> {
  if (!session) {
    return { status: "unauthenticated" };
  }

  const liveSession = await readLiveSessionRow(db, session, nowMs);
  if (!liveSession) {
    return { status: "unauthenticated" };
  }

  const eligible = await isEligibleEditorialScope(db, session.userId, scope);
  if (!eligible) {
    return { status: "not_eligible" };
  }

  if (!isEncryptionKeyConfigured(encryptionKey)) {
    return { status: "misconfigured" };
  }

  const verifiedSession = await readVerifiedMfaSession(
    db,
    session.tokenHash,
    session.userId,
    nowMs,
  );
  if (verifiedSession) {
    return { status: "verified", expiresAt: verifiedSession.expires_at };
  }

  const verifiedFactor = await db
    .prepare(
      `SELECT id
       FROM editorial_mfa_factors
       WHERE user_id = ?
         AND status = 'verified'
         AND revoked_at IS NULL
       LIMIT 1`,
    )
    .bind(session.userId)
    .first<{ id: string }>();

  const lockedUntil = await readActiveLockout(db, session.userId, nowMs);

  if (verifiedFactor) {
    return { status: "needs_verification", lockedUntil };
  }

  return { status: "needs_enrollment", lockedUntil };
}

export async function startEditorialMfaEnrollment(
  db: D1Database,
  session: ActiveSessionContext | null,
  encryptionKey: string | undefined,
  nowMs = Date.now(),
  scope: EditorialMfaScope = "bulletins",
): Promise<EditorialMfaEnrollmentResult> {
  if (!session) {
    return {
      ok: false,
      code: "unauthenticated",
      error: "Autenticação obrigatória.",
    };
  }

  const liveSession = await readLiveSessionRow(db, session, nowMs);
  if (!liveSession) {
    return {
      ok: false,
      code: "unauthenticated",
      error: "Sessão inválida ou expirada.",
    };
  }

  const eligible = await isEligibleEditorialScope(db, session.userId, scope);
  if (!eligible) {
    return {
      ok: false,
      code: "forbidden",
      error: "Sem permissão para configurar segundo fator editorial.",
    };
  }

  if (!isEncryptionKeyConfigured(encryptionKey)) {
    return {
      ok: false,
      code: "misconfigured",
      error: "Configuração de segurança editorial indisponível.",
    };
  }

  const lockedUntil = await readActiveLockout(db, session.userId, nowMs);
  if (lockedUntil !== null) {
    return {
      ok: false,
      code: "locked",
      error: "Muitas tentativas inválidas. Aguarde antes de continuar.",
      lockedUntil,
    };
  }

  const verifiedFactor = await db
    .prepare(
      `SELECT id
       FROM editorial_mfa_factors
       WHERE user_id = ?
         AND status = 'verified'
         AND revoked_at IS NULL
       LIMIT 1`,
    )
    .bind(session.userId)
    .first<{ id: string }>();

  if (verifiedFactor) {
    return {
      ok: false,
      code: "already_enrolled",
      error: "Um autenticador já está ativo para esta conta.",
    };
  }

  const factorId = crypto.randomUUID();
  const secretBytes = generateTotpSecret();
  const secretBase32 = encodeBase32(secretBytes);

  let encrypted;
  try {
    encrypted = await encryptTotpSecret(secretBytes, encryptionKey, {
      userId: session.userId,
      factorId,
    });
  } catch (error) {
    if (error instanceof EditorialMfaConfigError) {
      return {
        ok: false,
        code: "misconfigured",
        error: "Configuração de segurança editorial indisponível.",
      };
    }
    throw error;
  }

  const nowIso = new Date(nowMs).toISOString();

  await db.batch([
    db
      .prepare("DELETE FROM editorial_mfa_factors WHERE user_id = ? AND status = 'pending'")
      .bind(session.userId),
    db
      .prepare(
        `INSERT INTO editorial_mfa_factors (
           id, user_id, status, secret_ciphertext, secret_iv, secret_version,
           digits, period_seconds, algorithm, created_at
         )
         VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, 'SHA1', ?)`,
      )
      .bind(
        factorId,
        session.userId,
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.version,
        TOTP_DIGITS,
        TOTP_PERIOD_SECONDS,
        nowIso,
      ),
    db
      .prepare(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES (?, 'editorial_mfa.enrollment_started', 'editorial_mfa', ?, ?)`,
      )
      .bind(session.userId, factorId, JSON.stringify({ scope })),
  ]);

  const otpauthUri = buildOtpAuthUri({
    issuer: EDITORIAL_MFA_ISSUER,
    accountName: session.email,
    secretBase32,
    periodSeconds: TOTP_PERIOD_SECONDS,
    digits: TOTP_DIGITS,
  });

  return {
    ok: true,
    factorId,
    secretBase32,
    otpauthUri,
    issuer: EDITORIAL_MFA_ISSUER,
    accountName: session.email,
  };
}

export async function verifyEditorialMfa(
  db: D1Database,
  session: ActiveSessionContext | null,
  encryptionKey: string | undefined,
  code: string,
  nowMs = Date.now(),
  scope: EditorialMfaScope = "bulletins",
): Promise<EditorialMfaVerifyResult> {
  if (!session) {
    return {
      ok: false,
      code: "unauthenticated",
      error: "Autenticação obrigatória.",
    };
  }

  const liveSession = await readLiveSessionRow(db, session, nowMs);
  if (!liveSession) {
    return {
      ok: false,
      code: "unauthenticated",
      error: "Sessão inválida ou expirada.",
    };
  }

  const eligible = await isEligibleEditorialScope(db, session.userId, scope);
  if (!eligible) {
    return {
      ok: false,
      code: "forbidden",
      error: "Sem permissão para confirmar segundo fator editorial.",
    };
  }

  if (!isEncryptionKeyConfigured(encryptionKey)) {
    return {
      ok: false,
      code: "misconfigured",
      error: "Configuração de segurança editorial indisponível.",
    };
  }

  const existingLockout = await readActiveLockout(db, session.userId, nowMs);
  if (existingLockout !== null) {
    await writeAuditLog(db, session.userId, "editorial_mfa.rate_limited", null, {
      lockedUntil: existingLockout,
    });
    return {
      ok: false,
      code: "locked",
      error: "Muitas tentativas inválidas. Aguarde antes de tentar novamente.",
      lockedUntil: existingLockout,
    };
  }

  // Prefere fator já verificado; só usa pendente se ainda não houver fator verificado.
  const factor = await db
    .prepare(
      `SELECT id, user_id, status, secret_ciphertext, secret_iv, secret_version,
              digits, period_seconds, last_used_step
       FROM editorial_mfa_factors
       WHERE user_id = ?
         AND status IN ('verified', 'pending')
         AND revoked_at IS NULL
       ORDER BY CASE WHEN status = 'verified' THEN 0 ELSE 1 END
       LIMIT 1`,
    )
    .bind(session.userId)
    .first<FactorRow>();

  if (!factor) {
    return {
      ok: false,
      code: "not_enrolled",
      error: "Configure o aplicativo autenticador antes de informar o código.",
    };
  }

  let secretBytes: Uint8Array<ArrayBuffer>;
  try {
    secretBytes = await decryptTotpSecret(
      {
        ciphertext: factor.secret_ciphertext,
        iv: factor.secret_iv,
        version: factor.secret_version,
      },
      encryptionKey,
      { userId: session.userId, factorId: factor.id },
    );
  } catch (error) {
    if (error instanceof EditorialMfaConfigError) {
      return {
        ok: false,
        code: "misconfigured",
        error: "Configuração de segurança editorial indisponível.",
      };
    }
    return {
      ok: false,
      code: "unavailable",
      error: "Não foi possível validar o segundo fator neste momento.",
    };
  }

  const verification = await verifyTotp(secretBytes, code, {
    nowMs,
    periodSeconds: factor.period_seconds,
    digits: factor.digits,
    window: TOTP_WINDOW_STEPS,
  });

  const isReplay =
    verification.valid &&
    factor.last_used_step !== null &&
    verification.matchedStep <= factor.last_used_step;

  if (!verification.valid || isReplay) {
    const attemptState = await recordFailedAttempt(db, session.userId, nowMs);
    await writeAuditLog(
      db,
      session.userId,
      isReplay ? "editorial_mfa.replay_rejected" : "editorial_mfa.verification_failed",
      factor.id,
      {
        failedAttempts: attemptState.failedAttempts,
        locked: attemptState.lockedUntil !== null,
      },
    );

    if (attemptState.lockedUntil !== null) {
      return {
        ok: false,
        code: "locked",
        error: "Muitas tentativas inválidas. Aguarde antes de tentar novamente.",
        lockedUntil: attemptState.lockedUntil,
      };
    }

    return {
      ok: false,
      code: "invalid_code",
      error: "Código inválido ou já utilizado. Aguarde o próximo código do autenticador.",
    };
  }

  const nowIso = new Date(nowMs).toISOString();
  const enrolledNow = factor.status === "pending";

  // Atualização atômica condicionada ao passo monotônico: bloqueia replay concorrente.
  const updateResult = enrolledNow
    ? await db
        .prepare(
          `UPDATE editorial_mfa_factors
           SET status = 'verified',
               last_used_step = ?,
               verified_at = ?,
               last_verified_at = ?
           WHERE id = ?
             AND user_id = ?
             AND status = 'pending'
             AND revoked_at IS NULL
             AND (last_used_step IS NULL OR last_used_step < ?)`,
        )
        .bind(
          verification.matchedStep,
          nowIso,
          nowIso,
          factor.id,
          session.userId,
          verification.matchedStep,
        )
        .run()
    : await db
        .prepare(
          `UPDATE editorial_mfa_factors
           SET last_used_step = ?,
               last_verified_at = ?
           WHERE id = ?
             AND user_id = ?
             AND status = 'verified'
             AND revoked_at IS NULL
             AND (last_used_step IS NULL OR last_used_step < ?)`,
        )
        .bind(verification.matchedStep, nowIso, factor.id, session.userId, verification.matchedStep)
        .run();

  if (!updateResult.meta.changes) {
    const attemptState = await recordFailedAttempt(db, session.userId, nowMs);
    await writeAuditLog(db, session.userId, "editorial_mfa.replay_rejected", factor.id, {
      failedAttempts: attemptState.failedAttempts,
      concurrent: true,
    });
    return {
      ok: false,
      code: attemptState.lockedUntil !== null ? "locked" : "invalid_code",
      error:
        attemptState.lockedUntil !== null
          ? "Muitas tentativas inválidas. Aguarde antes de tentar novamente."
          : "Código inválido ou já utilizado. Aguarde o próximo código do autenticador.",
      ...(attemptState.lockedUntil !== null ? { lockedUntil: attemptState.lockedUntil } : {}),
    };
  }

  const expiresAt = Math.min(liveSession.expires_at, nowMs + EDITORIAL_MFA_SESSION_TTL_MS);
  if (expiresAt <= nowMs) {
    return {
      ok: false,
      code: "unauthenticated",
      error: "Sessão expirada. Entre novamente.",
    };
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO editorial_mfa_sessions (
           session_token_hash, user_id, factor_id, confirmed_at, expires_at, revoked_at
         )
         VALUES (?, ?, ?, ?, ?, NULL)
         ON CONFLICT (session_token_hash) DO UPDATE SET
           user_id = excluded.user_id,
           factor_id = excluded.factor_id,
           confirmed_at = excluded.confirmed_at,
           expires_at = excluded.expires_at,
           revoked_at = NULL`,
      )
      .bind(session.tokenHash, session.userId, factor.id, nowMs, expiresAt),
    db.prepare("DELETE FROM editorial_mfa_rate_limits WHERE user_id = ?").bind(session.userId),
    db
      .prepare(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
         VALUES (?, ?, 'editorial_mfa', ?, ?)`,
      )
      .bind(
        session.userId,
        enrolledNow ? "editorial_mfa.enrolled" : "editorial_mfa.session_confirmed",
        factor.id,
        JSON.stringify({ expiresAt, scope }),
      ),
  ]);

  return {
    ok: true,
    confirmedAt: nowMs,
    expiresAt,
    enrolledNow,
  };
}
