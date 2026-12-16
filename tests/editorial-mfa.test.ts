import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";
import { Miniflare } from "miniflare";
import { buildQrSvgPath, generateQrMatrix } from "../src/features/editorial-auth/qr-svg.ts";
import type { ActiveSessionContext } from "../src/server/auth.ts";
import {
  EDITORIAL_MFA_LOCKOUT_MS,
  EDITORIAL_MFA_SESSION_TTL_MS,
  checkBulletinEditorAccess,
  checkPastoralEditorAccess,
  getEditorialMfaStatus,
  getPastoralEditorCapabilities,
  isEligibleBulletinEditor,
  isEligiblePastoralEditor,
  startEditorialMfaEnrollment,
  verifyEditorialMfa,
} from "../src/server/editorial-mfa/core.ts";
import {
  EditorialMfaConfigError,
  decryptTotpSecret,
  encryptTotpSecret,
  isEncryptionKeyConfigured,
  parseEncryptionKey,
} from "../src/server/editorial-mfa/crypto.ts";
import {
  buildOtpAuthUri,
  decodeBase32,
  encodeBase32,
  generateHotp,
  generateTotp,
  verifyTotp,
} from "../src/server/editorial-mfa/totp.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const MIGRATION_FILES = [
  "0001_initial.sql",
  "0002_seed.sql",
  "0003_auth_email.sql",
  "0004_editorial_mfa.sql",
] as const;

// Chave fictícia exclusiva para testes locais (32 bytes / 64 hex chars, alta entropia).
const TEST_ENCRYPTION_KEY_HEX = "9f3a6c1e8b4d2057a1c3e5f7091b2d4f6a8c0e123456789abcdef0123456789a";
const TEST_ENCRYPTION_KEY_B64 = Buffer.from(TEST_ENCRYPTION_KEY_HEX, "hex").toString("base64");

class SqliteD1Statement {
  readonly #db: DatabaseSync;
  readonly #sql: string;
  #params: unknown[] = [];

  constructor(db: DatabaseSync, sql: string) {
    this.#db = db;
    this.#sql = sql;
  }

  bind(...values: unknown[]): this {
    this.#params = values;
    return this;
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const stmt = this.#db.prepare(this.#sql);
    const row = stmt.get(...(this.#params as never[]));
    return (row as T | undefined) ?? null;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
    const stmt = this.#db.prepare(this.#sql);
    const rows = stmt.all(...(this.#params as never[]));
    return { results: rows as T[] };
  }

  async run(): Promise<{ success: true; meta: { changes: number } }> {
    const stmt = this.#db.prepare(this.#sql);
    const result = stmt.run(...(this.#params as never[]));
    return {
      success: true,
      meta: { changes: Number(result.changes ?? 0) },
    };
  }
}

function loadMigrationSql(): string[] {
  const migrationsDir = path.join(REPO_ROOT, "migrations");
  return MIGRATION_FILES.map((file) => fs.readFileSync(path.join(migrationsDir, file), "utf8"));
}

function createSqliteD1(): { db: D1Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON;");

  for (const sql of loadMigrationSql()) {
    raw.exec(sql);
  }

  const adapter = {
    prepare(sql: string) {
      return new SqliteD1Statement(raw, sql);
    },
    async batch(statements: SqliteD1Statement[]) {
      raw.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const stmt of statements) {
          results.push(await stmt.run());
        }
        raw.exec("COMMIT");
        return results;
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
  };

  return { db: adapter as unknown as D1Database, raw };
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface SeedUserOptions {
  id: string;
  email: string;
  fullName: string;
  roles?: Array<{
    role: string;
    active?: 0 | 1;
    scopeType?: string | null;
    scopeId?: string | null;
  }>;
  role?: string;
  roleActive?: 0 | 1;
  scopeType?: string | null;
  scopeId?: string | null;
  userActive?: 0 | 1;
  profileActive?: 0 | 1;
  emailVerified?: boolean;
  institutionalAssignment?: { active: 0 | 1; revokedAt?: string | null };
}

function seedUser(raw: DatabaseSync, options: SeedUserOptions): void {
  const verifiedAt = options.emailVerified === false ? null : "2026-01-01T00:00:00.000Z";
  raw
    .prepare(
      `INSERT INTO users (id, email, password_hash, active, email_verified_at)
       VALUES (?, ?, 'pbkdf2$210000$test$test', ?, ?)`,
    )
    .run(options.id, options.email, options.userActive ?? 1, verifiedAt);

  raw
    .prepare(
      `INSERT INTO profiles (id, full_name, email, membership_status, active)
       VALUES (?, ?, ?, 'member', ?)`,
    )
    .run(options.id, options.fullName, options.email, options.profileActive ?? 1);

  const roles =
    options.roles ??
    (options.role
      ? [
          {
            role: options.role,
            active: options.roleActive ?? 1,
            scopeType: options.scopeType ?? null,
            scopeId: options.scopeId ?? null,
          },
        ]
      : []);

  for (const r of roles) {
    raw
      .prepare(
        `INSERT INTO user_roles (id, user_id, role, scope_type, scope_id, active)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        `role-${options.id}-${r.role}-${r.scopeType ?? "global"}`,
        options.id,
        r.role,
        r.scopeType ?? null,
        r.scopeId ?? null,
        r.active ?? 1,
      );
  }

  if (options.institutionalAssignment) {
    raw
      .prepare(
        `INSERT INTO editorial_assignments (user_id, section, active, revoked_at)
         VALUES (?, 'institucional', ?, ?)`,
      )
      .run(
        options.id,
        options.institutionalAssignment.active,
        options.institutionalAssignment.revokedAt ?? null,
      );
  }
}

async function seedSession(
  raw: DatabaseSync,
  userId: string,
  email: string,
  tokenSeed: string,
  expiresAt: number,
): Promise<ActiveSessionContext> {
  const tokenHash = await sha256Hex(tokenSeed);
  raw
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(tokenHash, userId, expiresAt);
  return { tokenHash, userId, email, expiresAt };
}

test("TOTP segue vetores oficiais RFC 6238 (SHA-1) incluindo timestamps > 2038", async () => {
  const rfcSecret = new TextEncoder().encode("12345678901234567890");
  const vectors: Array<[number, string]> = [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ];

  for (const [unixSeconds, expected6] of vectors) {
    const { code } = await generateTotp(rfcSecret, unixSeconds * 1000, 30, 6);
    assert.equal(code, expected6, `Falha no vetor RFC 6238 para t=${unixSeconds}`);
  }

  const encoded = encodeBase32(rfcSecret);
  assert.equal(encoded, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.deepEqual(decodeBase32(encoded), rfcSecret);
  assert.throws(() => decodeBase32("INVALID!189"));

  const uri = buildOtpAuthUri({
    issuer: "IP Casa Caiada",
    accountName: "editor@exemplo.local",
    secretBase32: encoded,
  });
  assert.match(uri, /^otpauth:\/\/totp\/IP%20Casa%20Caiada:editor%40exemplo\.local\?/);
  assert.match(uri, /secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ/);
  assert.match(uri, /digits=6/);
  assert.match(uri, /period=30/);
});

test("TOTP valida janela de +/- 1 passo (30s) e rejeita fora da janela ou formato inválido", async () => {
  const secret = new TextEncoder().encode("12345678901234567890");
  const baseMs = 1_760_000_015_000;
  const baseStep = Math.floor(baseMs / 1000 / 30);

  const codeMinus2 = await generateHotp(secret, baseStep - 2);
  const codeMinus1 = await generateHotp(secret, baseStep - 1);
  const codeCurrent = await generateHotp(secret, baseStep);
  const codePlus1 = await generateHotp(secret, baseStep + 1);
  const codePlus2 = await generateHotp(secret, baseStep + 2);

  assert.deepEqual(await verifyTotp(secret, codeMinus2, { nowMs: baseMs }), {
    valid: false,
    matchedStep: null,
  });
  assert.deepEqual(await verifyTotp(secret, codeMinus1, { nowMs: baseMs }), {
    valid: true,
    matchedStep: baseStep - 1,
  });
  assert.deepEqual(await verifyTotp(secret, codeCurrent, { nowMs: baseMs }), {
    valid: true,
    matchedStep: baseStep,
  });
  assert.deepEqual(await verifyTotp(secret, codePlus1, { nowMs: baseMs }), {
    valid: true,
    matchedStep: baseStep + 1,
  });
  assert.deepEqual(await verifyTotp(secret, codePlus2, { nowMs: baseMs }), {
    valid: false,
    matchedStep: null,
  });
  assert.deepEqual(await verifyTotp(secret, "12345", { nowMs: baseMs }), {
    valid: false,
    matchedStep: null,
  });
  assert.deepEqual(await verifyTotp(secret, "abcdef", { nowMs: baseMs }), {
    valid: false,
    matchedStep: null,
  });
});

test("Cifragem AES-256-GCM falha fechado sem chave válida e vincula AAD a userId/factorId", async () => {
  assert.equal(isEncryptionKeyConfigured(undefined), false);
  assert.equal(isEncryptionKeyConfigured(""), false);
  assert.equal(isEncryptionKeyConfigured("   "), false);
  assert.equal(isEncryptionKeyConfigured("curta-demais"), false);
  assert.equal(isEncryptionKeyConfigured("0".repeat(64)), false);
  assert.equal(isEncryptionKeyConfigured("aa".repeat(32)), false);
  assert.throws(() => parseEncryptionKey(undefined), EditorialMfaConfigError);
  assert.throws(() => parseEncryptionKey("ab".repeat(16)), EditorialMfaConfigError);

  assert.equal(isEncryptionKeyConfigured(TEST_ENCRYPTION_KEY_HEX), true);
  assert.equal(isEncryptionKeyConfigured(TEST_ENCRYPTION_KEY_B64), true);

  const secret = new Uint8Array(20);
  crypto.getRandomValues(secret);

  const enc1 = await encryptTotpSecret(secret, TEST_ENCRYPTION_KEY_HEX, {
    userId: "u-1",
    factorId: "f-1",
  });
  const enc2 = await encryptTotpSecret(secret, TEST_ENCRYPTION_KEY_B64, {
    userId: "u-1",
    factorId: "f-1",
  });
  assert.notEqual(enc1.iv, enc2.iv);
  assert.notEqual(enc1.ciphertext, enc2.ciphertext);

  const dec = await decryptTotpSecret(enc1, TEST_ENCRYPTION_KEY_B64, {
    userId: "u-1",
    factorId: "f-1",
  });
  assert.deepEqual(dec, secret);

  // Transplante de ciphertext entre usuários ou fatores deve falhar na tag GCM.
  await assert.rejects(() =>
    decryptTotpSecret(enc1, TEST_ENCRYPTION_KEY_HEX, { userId: "u-2", factorId: "f-1" }),
  );
  await assert.rejects(() =>
    decryptTotpSecret(enc1, TEST_ENCRYPTION_KEY_HEX, { userId: "u-1", factorId: "f-2" }),
  );
});

test("Gerador local de QR SVG produz matriz válida para URIs otpauth sem rede externa", () => {
  const uri = buildOtpAuthUri({
    issuer: "IP Casa Caiada",
    accountName: "comunicacao.teste@ipcasacaiada.local",
    secretBase32: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
  });
  const matrix = generateQrMatrix(uri);
  assert.ok(matrix.version >= 1 && matrix.version <= 10);
  assert.equal(matrix.size, matrix.version * 4 + 17);
  assert.equal(matrix.modules[0][0], true);
  assert.equal(matrix.modules[3][3], true);
  assert.equal(matrix.modules[0][7], false);
  assert.equal(matrix.modules[matrix.size - 8][8], true);

  const svg = buildQrSvgPath(matrix, 4);
  assert.equal(svg.viewBoxSize, matrix.size + 8);
  assert.ok(svg.pathData.startsWith("M"));
  assert.ok(svg.pathData.length > 500);
});

test("Matriz de permissões institucionais preserva menor privilégio e nega por padrão", async () => {
  const { db, raw } = createSqliteD1();
  const nowMs = 1_760_000_000_000;
  const futureExp = nowMs + 86_400_000;

  seedUser(raw, { id: "u-admin", email: "admin@test.local", fullName: "Admin", role: "admin" });
  seedUser(raw, {
    id: "u-pastor",
    email: "pastor@test.local",
    fullName: "Pastor",
    roles: [{ role: "member" }, { role: "pastor" }],
  });
  seedUser(raw, {
    id: "u-comm-ok",
    email: "comm-ok@test.local",
    fullName: "Comunicacao Designada",
    role: "communication",
    institutionalAssignment: { active: 1 },
  });
  seedUser(raw, {
    id: "u-comm-no-assign",
    email: "comm-no@test.local",
    fullName: "Comunicacao Sem Designacao",
    role: "communication",
  });
  seedUser(raw, {
    id: "u-comm-revoked",
    email: "comm-rev@test.local",
    fullName: "Comunicacao Revogada",
    role: "communication",
    institutionalAssignment: { active: 0, revokedAt: "2026-02-01T00:00:00.000Z" },
  });
  seedUser(raw, {
    id: "u-comm-scoped",
    email: "comm-scoped@test.local",
    fullName: "Comunicacao Escopo",
    role: "communication",
    scopeType: "congregation",
    scopeId: "00000000-0000-4000-8000-000000000001",
    institutionalAssignment: { active: 1 },
  });
  seedUser(raw, {
    id: "u-pastor-scoped",
    email: "pastor-scoped@test.local",
    fullName: "Pastor Escopo",
    role: "pastor",
    scopeType: "congregation",
    scopeId: "00000000-0000-4000-8000-000000000001",
  });
  seedUser(raw, {
    id: "u-elder",
    email: "elder@test.local",
    fullName: "Presbitero",
    role: "elder",
    institutionalAssignment: { active: 1 },
  });
  seedUser(raw, {
    id: "u-deacon",
    email: "deacon@test.local",
    fullName: "Diacono",
    role: "deacon",
  });
  seedUser(raw, { id: "u-member", email: "member@test.local", fullName: "Membro", role: "member" });
  seedUser(raw, {
    id: "u-visitor",
    email: "visitor@test.local",
    fullName: "Visitante",
    role: "visitor",
  });
  seedUser(raw, {
    id: "u-ministry",
    email: "min@test.local",
    fullName: "Lider Ministerio",
    role: "ministry_leader",
  });
  seedUser(raw, {
    id: "u-admin-inactive",
    email: "admin-off@test.local",
    fullName: "Admin Inativo",
    role: "admin",
    profileActive: 0,
  });
  seedUser(raw, {
    id: "u-admin-unverified",
    email: "admin-unver@test.local",
    fullName: "Admin Sem Email Confirmado",
    role: "admin",
    emailVerified: false,
  });

  // Elegíveis: admin global, pastor global (mesmo cumulativo com member), comunicação com designação ativa
  assert.equal(await isEligibleBulletinEditor(db, "u-admin"), true);
  assert.equal(await isEligibleBulletinEditor(db, "u-pastor"), true);
  assert.equal(await isEligibleBulletinEditor(db, "u-comm-ok"), true);

  // Restrição CHECK no banco impede designação ativa com revoked_at preenchido
  assert.throws(() => {
    raw
      .prepare(
        `INSERT INTO editorial_assignments (user_id, section, active, revoked_at)
         VALUES ('u-comm-no-assign', 'institucional', 1, '2026-01-02T00:00:00.000Z')`,
      )
      .run();
  });

  const deniedIds = [
    "u-comm-no-assign",
    "u-comm-revoked",
    "u-comm-scoped",
    "u-pastor-scoped",
    "u-elder",
    "u-deacon",
    "u-member",
    "u-visitor",
    "u-ministry",
    "u-admin-inactive",
    "u-admin-unverified",
  ];
  for (const id of deniedIds) {
    assert.equal(
      await isEligibleBulletinEditor(db, id),
      false,
      `Usuário ${id} não deveria ser elegível`,
    );
  }

  // Sem sessão -> 401
  const unauth = await checkBulletinEditorAccess(db, null, TEST_ENCRYPTION_KEY_HEX, nowMs);
  assert.equal(unauth.ok, false);
  if (!unauth.ok) assert.equal(unauth.status, 401);

  // Sessão expirada -> 401
  const expiredSession = await seedSession(
    raw,
    "u-admin",
    "admin@test.local",
    "tok-exp",
    nowMs - 1000,
  );
  const expiredCheck = await checkBulletinEditorAccess(
    db,
    expiredSession,
    TEST_ENCRYPTION_KEY_HEX,
    nowMs,
  );
  assert.equal(expiredCheck.ok, false);
  if (!expiredCheck.ok) assert.equal(expiredCheck.status, 401);

  // Presbítero, membro e comunicação sem designação -> 403 forbidden
  for (const [id, email] of [
    ["u-elder", "elder@test.local"],
    ["u-member", "member@test.local"],
    ["u-comm-no-assign", "comm-no@test.local"],
  ] as const) {
    const sess = await seedSession(raw, id, email, `tok-${id}`, futureExp);
    const access = await checkBulletinEditorAccess(db, sess, TEST_ENCRYPTION_KEY_HEX, nowMs);
    assert.equal(access.ok, false);
    if (!access.ok) {
      assert.equal(access.status, 403);
      assert.equal(access.code, "forbidden");
    }
    const status = await getEditorialMfaStatus(db, sess, TEST_ENCRYPTION_KEY_HEX, nowMs);
    assert.deepEqual(status, { status: "not_eligible" });
    const enroll = await startEditorialMfaEnrollment(db, sess, TEST_ENCRYPTION_KEY_HEX, nowMs);
    assert.equal(enroll.ok, false);
    if (!enroll.ok) assert.equal(enroll.code, "forbidden");
  }

  // Admin e Pastor conseguem completar MFA e passam a retornar { ok: true, userId }
  for (const [id, email] of [
    ["u-admin", "admin@test.local"],
    ["u-pastor", "pastor@test.local"],
  ] as const) {
    const sess = await seedSession(raw, id, email, `tok-ok-${id}`, futureExp);
    const enroll = await startEditorialMfaEnrollment(db, sess, TEST_ENCRYPTION_KEY_HEX, nowMs);
    assert.equal(enroll.ok, true);
    if (!enroll.ok) continue;
    const { code } = await generateTotp(decodeBase32(enroll.secretBase32), nowMs);
    const ver = await verifyEditorialMfa(db, sess, TEST_ENCRYPTION_KEY_HEX, code, nowMs);
    assert.equal(ver.ok, true);
    const acc = await checkBulletinEditorAccess(db, sess, TEST_ENCRYPTION_KEY_HEX, nowMs);
    assert.deepEqual(acc, { ok: true, userId: id });
  }
});

test("Ciclo completo de MFA TOTP por sessão, janela, replay, lockout, revogação e falha fechada", async () => {
  const { db, raw } = createSqliteD1();
  const baseMs = 1_760_000_010_000;
  const sessionExp = baseMs + 30 * 24 * 60 * 60 * 1000;

  seedUser(raw, {
    id: "u-editor",
    email: "comunicacao@ipcc.local",
    fullName: "Editora Ficticia",
    role: "communication",
    institutionalAssignment: { active: 1 },
  });

  const sessionA = await seedSession(
    raw,
    "u-editor",
    "comunicacao@ipcc.local",
    "session-token-a",
    sessionExp,
  );

  // 1. Fail-closed sem chave de cifragem
  assert.deepEqual(await getEditorialMfaStatus(db, sessionA, undefined, baseMs), {
    status: "misconfigured",
  });
  const misconfAccess = await checkBulletinEditorAccess(db, sessionA, undefined, baseMs);
  assert.equal(misconfAccess.ok, false);
  if (!misconfAccess.ok) {
    assert.equal(misconfAccess.status, 403);
    assert.equal(misconfAccess.code, "misconfigured");
  }
  const misconfEnroll = await startEditorialMfaEnrollment(db, sessionA, "", baseMs);
  assert.equal(misconfEnroll.ok, false);
  if (!misconfEnroll.ok) assert.equal(misconfEnroll.code, "misconfigured");

  // 2. Antes de confirmar MFA, acesso é negado (403 mfa_required)
  const beforeMfa = await checkBulletinEditorAccess(db, sessionA, TEST_ENCRYPTION_KEY_HEX, baseMs);
  assert.equal(beforeMfa.ok, false);
  if (!beforeMfa.ok) {
    assert.equal(beforeMfa.status, 403);
    assert.equal(beforeMfa.code, "mfa_required");
  }
  assert.deepEqual(await getEditorialMfaStatus(db, sessionA, TEST_ENCRYPTION_KEY_HEX, baseMs), {
    status: "needs_enrollment",
    lockedUntil: null,
  });

  // 3. Cadastro TOTP real com segredo cifrado em repouso
  const enrolled = await startEditorialMfaEnrollment(db, sessionA, TEST_ENCRYPTION_KEY_HEX, baseMs);
  assert.equal(enrolled.ok, true);
  if (!enrolled.ok) throw new Error("Esperava cadastro válido");

  const storedFactor = raw
    .prepare("SELECT status, secret_ciphertext, secret_iv FROM editorial_mfa_factors WHERE id = ?")
    .get(enrolled.factorId) as { status: string; secret_ciphertext: string; secret_iv: string };
  assert.equal(storedFactor.status, "pending");
  assert.equal(storedFactor.secret_ciphertext.includes(enrolled.secretBase32), false);

  const secretBytes = decodeBase32(enrolled.secretBase32);
  // Aceita código do passo -1 (tolerância de relógio -30s) na primeira confirmação
  const { code: stepMinus1Code } = await generateTotp(secretBytes, baseMs - 30_000);
  const confirmA = await verifyEditorialMfa(
    db,
    sessionA,
    TEST_ENCRYPTION_KEY_HEX,
    stepMinus1Code,
    baseMs,
  );
  assert.equal(confirmA.ok, true);
  if (confirmA.ok) assert.equal(confirmA.enrolledNow, true);

  assert.deepEqual(await checkBulletinEditorAccess(db, sessionA, TEST_ENCRYPTION_KEY_HEX, baseMs), {
    ok: true,
    userId: "u-editor",
  });
  assert.equal(
    (await getEditorialMfaStatus(db, sessionA, TEST_ENCRYPTION_KEY_HEX, baseMs)).status,
    "verified",
  );

  // 4. Não permite sobrescrever fator já verificado com novo enrollment
  const reEnroll = await startEditorialMfaEnrollment(db, sessionA, TEST_ENCRYPTION_KEY_HEX, baseMs);
  assert.equal(reEnroll.ok, false);
  if (!reEnroll.ok) assert.equal(reEnroll.code, "already_enrolled");

  // 5. Nova sessão (B) exige confirmação própria e rejeita replay do passo -1
  const sessionB = await seedSession(
    raw,
    "u-editor",
    "comunicacao@ipcc.local",
    "session-token-b",
    sessionExp,
  );
  const accessBBefore = await checkBulletinEditorAccess(
    db,
    sessionB,
    TEST_ENCRYPTION_KEY_HEX,
    baseMs + 1000,
  );
  assert.equal(accessBBefore.ok, false);
  if (!accessBBefore.ok) {
    assert.equal(accessBBefore.status, 403);
    assert.equal(accessBBefore.code, "mfa_required");
  }

  const replayMinus1 = await verifyEditorialMfa(
    db,
    sessionB,
    TEST_ENCRYPTION_KEY_HEX,
    stepMinus1Code,
    baseMs + 1000,
  );
  assert.equal(replayMinus1.ok, false);
  if (!replayMinus1.ok) assert.equal(replayMinus1.code, "invalid_code");

  // Código do passo 0 (estritamente maior que -1) confirma sessão B
  const { code: step0Code } = await generateTotp(secretBytes, baseMs);
  const confirmB = await verifyEditorialMfa(
    db,
    sessionB,
    TEST_ENCRYPTION_KEY_HEX,
    step0Code,
    baseMs + 2000,
  );
  assert.equal(confirmB.ok, true);
  if (confirmB.ok) assert.equal(confirmB.enrolledNow, false);

  // Replay do passo 0 agora falha
  const replay0 = await verifyEditorialMfa(
    db,
    sessionB,
    TEST_ENCRYPTION_KEY_HEX,
    step0Code,
    baseMs + 3000,
  );
  assert.equal(replay0.ok, false);

  // 6. Proteção contra tentativas excessivas:
  // replay0 acima já contabilizou 1 falha dentro da janela de 15 min;
  // mais 3 tentativas erradas mantêm invalid_code e a 4ª (5ª total) dispara bloqueio de 15 min.
  const sessionC = await seedSession(
    raw,
    "u-editor",
    "comunicacao@ipcc.local",
    "session-token-c",
    sessionExp,
  );
  const bruteStartMs = baseMs + 90_000;
  const { code: validDuringBrute } = await generateTotp(secretBytes, bruteStartMs);
  const validCodes = await Promise.all(
    [-30_000, 0, 30_000].map(
      async (offset) => (await generateTotp(secretBytes, bruteStartMs + offset)).code,
    ),
  );
  const wrongCode = ["000000", "111111", "222222", "333333"].find(
    (code) => !validCodes.includes(code),
  )!;

  // Cada tentativa simultânea entra no contador da conta uma única vez.
  const attempts = await Promise.all(
    Array.from({ length: 3 }, () =>
      verifyEditorialMfa(db, sessionC, TEST_ENCRYPTION_KEY_HEX, wrongCode, bruteStartMs),
    ),
  );
  for (const result of attempts) {
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "invalid_code");
  }
  const fifth = await verifyEditorialMfa(
    db,
    sessionC,
    TEST_ENCRYPTION_KEY_HEX,
    wrongCode,
    bruteStartMs + 500,
  );
  assert.equal(fifth.ok, false);
  if (!fifth.ok) {
    assert.equal(fifth.code, "locked");
    assert.equal(fifth.lockedUntil, bruteStartMs + 500 + EDITORIAL_MFA_LOCKOUT_MS);
  }

  const sessionD = await seedSession(
    raw,
    "u-editor",
    "comunicacao@ipcc.local",
    "session-token-d",
    sessionExp,
  );
  const duringLock = await verifyEditorialMfa(
    db,
    sessionD,
    TEST_ENCRYPTION_KEY_HEX,
    validDuringBrute,
    bruteStartMs + 1000,
  );
  assert.equal(duringLock.ok, false);
  if (!duringLock.ok) assert.equal(duringLock.code, "locked");

  const afterLockMs = bruteStartMs + 500 + EDITORIAL_MFA_LOCKOUT_MS + 1000;
  const { code: afterLockCode } = await generateTotp(secretBytes, afterLockMs);
  const confirmD = await verifyEditorialMfa(
    db,
    sessionD,
    TEST_ENCRYPTION_KEY_HEX,
    afterLockCode,
    afterLockMs,
  );
  assert.equal(confirmD.ok, true);

  // 7. Expiração do TTL de confirmação MFA (12h) exige nova confirmação mesmo com sessão normal ativa
  const afterMfaTtlMs = afterLockMs + EDITORIAL_MFA_SESSION_TTL_MS + 1;
  const expiredMfa = await checkBulletinEditorAccess(
    db,
    sessionD,
    TEST_ENCRYPTION_KEY_HEX,
    afterMfaTtlMs,
  );
  assert.equal(expiredMfa.ok, false);
  if (!expiredMfa.ok) {
    assert.equal(expiredMfa.status, 403);
    assert.equal(expiredMfa.code, "mfa_required");
  }

  // 8. Logout (exclusão em sessions) remove confirmação MFA em cascata
  raw.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sessionA.tokenHash);
  assert.equal(
    raw
      .prepare("SELECT session_token_hash FROM editorial_mfa_sessions WHERE session_token_hash = ?")
      .get(sessionA.tokenHash),
    undefined,
  );

  // 9. Revogação do fator TOTP invalida imediatamente sessão já verificada (B) e volta para needs_enrollment
  raw
    .prepare(
      `UPDATE editorial_mfa_factors
       SET status = 'revoked', revoked_at = '2026-03-01T00:00:00.000Z'
       WHERE id = ?`,
    )
    .run(enrolled.factorId);
  const afterFactorRevoke = await checkBulletinEditorAccess(
    db,
    sessionB,
    TEST_ENCRYPTION_KEY_HEX,
    baseMs + 5000,
  );
  assert.equal(afterFactorRevoke.ok, false);
  if (!afterFactorRevoke.ok) {
    assert.equal(afterFactorRevoke.status, 403);
    assert.equal(afterFactorRevoke.code, "mfa_required");
  }
  assert.deepEqual(
    await getEditorialMfaStatus(db, sessionB, TEST_ENCRYPTION_KEY_HEX, baseMs + 5000),
    { status: "needs_enrollment", lockedUntil: null },
  );

  // 10. Revogação da designação institucional bloqueia imediatamente
  raw
    .prepare(
      `UPDATE editorial_assignments
       SET active = 0, revoked_at = '2026-03-01T00:00:00.000Z'
       WHERE user_id = 'u-editor' AND section = 'institucional'`,
    )
    .run();
  const afterAssignRevoke = await checkBulletinEditorAccess(
    db,
    sessionB,
    TEST_ENCRYPTION_KEY_HEX,
    baseMs + 6000,
  );
  assert.equal(afterAssignRevoke.ok, false);
  if (!afterAssignRevoke.ok) {
    assert.equal(afterAssignRevoke.status, 403);
    assert.equal(afterAssignRevoke.code, "forbidden");
  }

  // 11. Nenhum segredo, URI otpauth, chave ou código OTP aparece em audit_logs
  const auditRows = raw.prepare("SELECT action, metadata FROM audit_logs").all() as Array<{
    action: string;
    metadata: string;
  }>;
  assert.ok(auditRows.length >= 7);
  const serializedLogs = JSON.stringify(auditRows);
  assert.equal(serializedLogs.includes(enrolled.secretBase32), false);
  assert.equal(serializedLogs.includes(enrolled.otpauthUri), false);
  assert.equal(serializedLogs.includes(TEST_ENCRYPTION_KEY_HEX), false);
  assert.equal(serializedLogs.includes(stepMinus1Code), false);
  assert.equal(serializedLogs.includes(step0Code), false);
  assert.equal(serializedLogs.includes(afterLockCode), false);
});

test("Prova integrada em Cloudflare Worker (workerd) + D1 real via Miniflare com dados fictícios", async () => {
  const workerSource = `
    import {
      checkBulletinEditorAccess,
      getEditorialMfaStatus,
      startEditorialMfaEnrollment,
      verifyEditorialMfa,
    } from ${JSON.stringify(path.join(REPO_ROOT, "src/server/editorial-mfa/core.ts"))};

    async function sha256Hex(value) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }

    async function readCookieSession(db, request) {
      const cookie = request.headers.get("cookie") || "";
      const match = cookie.match(/(?:^|;\\s*)ipcc_session=([^;]+)/);
      if (!match) return null;
      const tokenHash = await sha256Hex(decodeURIComponent(match[1]));
      const now = Date.now();
      const row = await db
        .prepare(\`
          SELECT s.user_id, s.expires_at, u.email
          FROM sessions s
          JOIN users u ON u.id = s.user_id
          JOIN profiles p ON p.id = u.id
          WHERE s.token_hash = ?
            AND s.expires_at > ?
            AND u.active = 1
            AND u.email_verified_at IS NOT NULL
            AND p.active = 1
          LIMIT 1
        \`)
        .bind(tokenHash, now)
        .first();
      if (!row) return null;
      return { tokenHash, userId: row.user_id, email: row.email, expiresAt: row.expires_at };
    }

    export default {
      async fetch(request, env) {
        const url = new URL(request.url);
        const session = await readCookieSession(env.DB, request);
        const key = env.EDITORIAL_MFA_ENCRYPTION_KEY;

        if (url.pathname === "/require-editor") {
          const res = await checkBulletinEditorAccess(env.DB, session, key);
          if (!res.ok) {
            return new Response(JSON.stringify({ error: res.message, code: res.code }), {
              status: res.status,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }
          return Response.json({ userId: res.userId });
        }
        if (url.pathname === "/mfa/status") {
          return Response.json(await getEditorialMfaStatus(env.DB, session, key));
        }
        if (url.pathname === "/mfa/enroll" && request.method === "POST") {
          return Response.json(await startEditorialMfaEnrollment(env.DB, session, key));
        }
        if (url.pathname === "/mfa/verify" && request.method === "POST") {
          const { code } = await request.json();
          return Response.json(await verifyEditorialMfa(env.DB, session, key, code));
        }
        return new Response("not found", { status: 404 });
      },
    };
  `;

  const bundled = await esbuild({
    stdin: { contents: workerSource, resolveDir: REPO_ROOT, loader: "ts" },
    bundle: true,
    format: "esm",
    platform: "neutral",
    write: false,
  });
  const script = bundled.outputFiles[0].text;

  const mf = new Miniflare({
    workers: [
      {
        config: {
          name: "editorial-mfa-test",
          compatibilityDate: "2026-12-07",
          manifest: {
            mainModule: "worker.mjs",
            modules: {
              "worker.mjs": { type: "esm", contents: script },
            },
          },
          env: {
            DB: { type: "d1", name: "website-mfa-test" },
            EDITORIAL_MFA_ENCRYPTION_KEY: { type: "text", value: TEST_ENCRYPTION_KEY_B64 },
          },
        },
      },
    ],
  });

  try {
    const d1 = await mf.getD1Database("DB");
    for (const sql of loadMigrationSql()) {
      const statements = sql
        .split(/;\s*(?:\r?\n|$)/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith("PRAGMA "));
      for (const stmt of statements) {
        await d1.prepare(stmt).run();
      }
    }

    const futureExp = Date.now() + 86_400_000;
    const tokenPastor = "cookie-token-pastor-worker-test";
    const tokenElder = "cookie-token-elder-worker-test";
    const tokenPastorHash = await sha256Hex(tokenPastor);
    const tokenElderHash = await sha256Hex(tokenElder);

    await d1.batch([
      d1.prepare(
        `INSERT INTO users (id, email, password_hash, active, email_verified_at)
           VALUES ('w-pastor', 'pastor.worker@ipcc.local', 'pbkdf2$210000$x$y', 1, '2026-01-01T00:00:00Z')`,
      ),
      d1.prepare(
        `INSERT INTO profiles (id, full_name, email, membership_status, active)
           VALUES ('w-pastor', 'Pastor Worker', 'pastor.worker@ipcc.local', 'member', 1)`,
      ),
      d1.prepare(
        `INSERT INTO user_roles (id, user_id, role, active)
           VALUES ('r-w-pastor', 'w-pastor', 'pastor', 1)`,
      ),
      d1
        .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, 'w-pastor', ?)")
        .bind(tokenPastorHash, futureExp),
      d1.prepare(
        `INSERT INTO users (id, email, password_hash, active, email_verified_at)
           VALUES ('w-elder', 'presbitero.worker@ipcc.local', 'pbkdf2$210000$x$y', 1, '2026-01-01T00:00:00Z')`,
      ),
      d1.prepare(
        `INSERT INTO profiles (id, full_name, email, membership_status, active)
           VALUES ('w-elder', 'Presbitero Worker', 'presbitero.worker@ipcc.local', 'member', 1)`,
      ),
      d1.prepare(
        `INSERT INTO user_roles (id, user_id, role, active)
           VALUES ('r-w-elder', 'w-elder', 'elder', 1)`,
      ),
      d1
        .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, 'w-elder', ?)")
        .bind(tokenElderHash, futureExp),
    ]);

    // 1. Sem cookie -> 401
    const rUnauth = await mf.dispatchFetch("https://worker.local/require-editor");
    assert.equal(rUnauth.status, 401);

    // 2. Presbítero com cookie válido -> 403 forbidden
    const rElder = await mf.dispatchFetch("https://worker.local/require-editor", {
      headers: { cookie: `ipcc_session=${tokenElder}` },
    });
    assert.equal(rElder.status, 403);
    assert.equal(((await rElder.json()) as { code: string }).code, "forbidden");

    // 3. Pastor antes do MFA -> 403 mfa_required
    const rPastorBefore = await mf.dispatchFetch("https://worker.local/require-editor", {
      headers: { cookie: `ipcc_session=${tokenPastor}` },
    });
    assert.equal(rPastorBefore.status, 403);
    assert.equal(((await rPastorBefore.json()) as { code: string }).code, "mfa_required");

    // 4. Pastor cadastra e confirma TOTP no Worker/D1 real
    const rEnroll = await mf.dispatchFetch("https://worker.local/mfa/enroll", {
      method: "POST",
      headers: { cookie: `ipcc_session=${tokenPastor}` },
    });
    const enrollBody = (await rEnroll.json()) as { ok: true; secretBase32: string };
    assert.equal(enrollBody.ok, true);

    const { code } = await generateTotp(decodeBase32(enrollBody.secretBase32), Date.now());
    const rVerify = await mf.dispatchFetch("https://worker.local/mfa/verify", {
      method: "POST",
      headers: {
        cookie: `ipcc_session=${tokenPastor}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ code }),
    });
    assert.equal(((await rVerify.json()) as { ok: boolean }).ok, true);

    // 5. Agora /require-editor retorna 200 { userId: "w-pastor" } e /mfa/status retorna verified
    const rPastorAfter = await mf.dispatchFetch("https://worker.local/require-editor", {
      headers: { cookie: `ipcc_session=${tokenPastor}` },
    });
    assert.equal(rPastorAfter.status, 200);
    assert.deepEqual(await rPastorAfter.json(), { userId: "w-pastor" });

    const rStatusAfter = await mf.dispatchFetch("https://worker.local/mfa/status", {
      headers: { cookie: `ipcc_session=${tokenPastor}` },
    });
    assert.equal(((await rStatusAfter.json()) as { status: string }).status, "verified");

    // 6. Replay imediato do mesmo código no Worker/D1 falha
    const rReplay = await mf.dispatchFetch("https://worker.local/mfa/verify", {
      method: "POST",
      headers: {
        cookie: `ipcc_session=${tokenPastor}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ code }),
    });
    assert.equal(((await rReplay.json()) as { ok: boolean }).ok, false);
  } finally {
    await mf.dispose();
  }

  // 7. Worker sem binding EDITORIAL_MFA_ENCRYPTION_KEY falha fechado
  const mfNoKey = new Miniflare({
    workers: [
      {
        config: {
          name: "editorial-mfa-nokey-test",
          compatibilityDate: "2026-12-07",
          manifest: {
            mainModule: "worker.mjs",
            modules: {
              "worker.mjs": { type: "esm", contents: script },
            },
          },
          env: {
            DB: { type: "d1", name: "website-mfa-nokey-test" },
          },
        },
      },
    ],
  });
  try {
    const d1 = await mfNoKey.getD1Database("DB");
    for (const sql of loadMigrationSql()) {
      const statements = sql
        .split(/;\s*(?:\r?\n|$)/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith("PRAGMA "));
      for (const stmt of statements) {
        await d1.prepare(stmt).run();
      }
    }
    const tokenAdmin = "cookie-token-admin-nokey";
    const tokenAdminHash = await sha256Hex(tokenAdmin);
    await d1.batch([
      d1.prepare(
        `INSERT INTO users (id, email, password_hash, active, email_verified_at)
         VALUES ('w-admin', 'admin.nokey@ipcc.local', 'pbkdf2$210000$x$y', 1, '2026-01-01T00:00:00Z')`,
      ),
      d1.prepare(
        `INSERT INTO profiles (id, full_name, email, membership_status, active)
         VALUES ('w-admin', 'Admin NoKey', 'admin.nokey@ipcc.local', 'member', 1)`,
      ),
      d1.prepare(
        `INSERT INTO user_roles (id, user_id, role, active)
         VALUES ('r-w-admin', 'w-admin', 'admin', 1)`,
      ),
      d1
        .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, 'w-admin', ?)")
        .bind(tokenAdminHash, Date.now() + 86_400_000),
    ]);

    const rNoKey = await mfNoKey.dispatchFetch("https://worker.local/require-editor", {
      headers: { cookie: `ipcc_session=${tokenAdmin}` },
    });
    assert.equal(rNoKey.status, 403);
    assert.equal(((await rNoKey.json()) as { code: string }).code, "misconfigured");
  } finally {
    await mfNoKey.dispose();
  }
});

test("Escopos editoriais de MFA isolam elegibilidade entre Boletins e Devocionais (presbítero segue proibido de Boletins e comunicação não acessa Pastoral)", async () => {
  const { db, raw } = createSqliteD1();
  try {
    const baseMs = Date.UTC(2026, 11, 10, 17, 0, 0);
    const seedAccount = (
      id: string,
      email: string,
      role: string,
      opts: {
        scopeType?: string | null;
        scopeId?: string | null;
        institutionalAssignment?: boolean;
      } = {},
    ) => {
      raw
        .prepare(
          `INSERT INTO users (id, email, password_hash, active, email_verified_at)
           VALUES (?, ?, 'pbkdf2$210000$salt$hash', 1, '2026-01-01T00:00:00.000Z')`,
        )
        .run(id, email);
      raw
        .prepare(
          `INSERT INTO profiles (id, full_name, email, membership_status, active)
           VALUES (?, ?, ?, 'member', 1)`,
        )
        .run(id, `Conta ${id}`, email);
      raw
        .prepare(
          `INSERT INTO user_roles (id, user_id, role, scope_type, scope_id, active)
           VALUES (?, ?, ?, ?, ?, 1)`,
        )
        .run(`role-${id}`, id, role, opts.scopeType ?? null, opts.scopeId ?? null);
      if (opts.institutionalAssignment) {
        raw
          .prepare(
            `INSERT INTO editorial_assignments (user_id, section, active, granted_by, revoked_at)
             VALUES (?, 'institucional', 1, ?, NULL)`,
          )
          .run(id, id);
      }
      const tokenHash = `hash-${id}`;
      const expiresAt = baseMs + 24 * 60 * 60 * 1000;
      raw
        .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
        .run(tokenHash, id, expiresAt);
      return { tokenHash, userId: id, email, expiresAt } satisfies ActiveSessionContext;
    };

    const elderSession = seedAccount("u-elder", "presbitero@example.invalid", "elder");
    const commSession = seedAccount("u-comm", "comunicacao@example.invalid", "communication", {
      institutionalAssignment: true,
    });
    const pastorSession = seedAccount("u-pastor", "pastor@example.invalid", "pastor");
    const adminSession = seedAccount("u-admin", "admin@example.invalid", "admin");
    const deaconSession = seedAccount("u-deacon", "diacono@example.invalid", "deacon");
    const scopedElderSession = seedAccount("u-scoped-elder", "scoped@example.invalid", "elder", {
      scopeType: "ministry",
      scopeId: "m-1",
    });

    // Elegibilidade por área
    assert.equal(await isEligiblePastoralEditor(db, "u-elder"), true);
    assert.equal(await isEligibleBulletinEditor(db, "u-elder"), false);
    assert.deepEqual(await getPastoralEditorCapabilities(db, "u-elder"), {
      canEdit: true,
      canPublish: false,
      canWithdraw: false,
    });

    assert.equal(await isEligibleBulletinEditor(db, "u-comm"), true);
    assert.equal(await isEligiblePastoralEditor(db, "u-comm"), false);
    assert.equal(await getPastoralEditorCapabilities(db, "u-comm"), null);

    assert.deepEqual(await getPastoralEditorCapabilities(db, "u-pastor"), {
      canEdit: true,
      canPublish: true,
      canWithdraw: true,
    });
    assert.deepEqual(await getPastoralEditorCapabilities(db, "u-admin"), {
      canEdit: true,
      canPublish: true,
      canWithdraw: true,
    });
    assert.equal(await isEligiblePastoralEditor(db, "u-deacon"), false);
    assert.equal(await isEligiblePastoralEditor(db, "u-scoped-elder"), false);

    // Presbítero configura e confirma TOTP no escopo pastoral
    assert.deepEqual(
      await getEditorialMfaStatus(db, elderSession, TEST_ENCRYPTION_KEY_HEX, baseMs, "bulletins"),
      { status: "not_eligible" },
    );
    assert.deepEqual(
      await getEditorialMfaStatus(db, elderSession, TEST_ENCRYPTION_KEY_HEX, baseMs, "pastoral"),
      { status: "needs_enrollment", lockedUntil: null },
    );
    const elderEnrolBulletins = await startEditorialMfaEnrollment(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
      "bulletins",
    );
    assert.equal(elderEnrolBulletins.ok, false);
    assert.equal(elderEnrolBulletins.code, "forbidden");

    const elderEnrolPastoral = await startEditorialMfaEnrollment(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
      "pastoral",
    );
    assert.equal(elderEnrolPastoral.ok, true);
    const { code: elderCode } = await generateTotp(
      decodeBase32(elderEnrolPastoral.secretBase32),
      baseMs,
    );

    // Antes de confirmar, pastoral exige MFA
    const elderBefore = await checkPastoralEditorAccess(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
    );
    assert.equal(elderBefore.ok, false);
    assert.equal(elderBefore.code, "mfa_required");

    // Confirmar no escopo bulletins continua proibido para presbítero
    const elderVerifyBulletins = await verifyEditorialMfa(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      elderCode,
      baseMs,
      "bulletins",
    );
    assert.equal(elderVerifyBulletins.ok, false);
    assert.equal(elderVerifyBulletins.code, "forbidden");

    // Confirmar no escopo pastoral libera Devocionais (rascunho próprio) e mantém Boletins proibido
    const elderVerifyPastoral = await verifyEditorialMfa(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      elderCode,
      baseMs,
      "pastoral",
    );
    assert.equal(elderVerifyPastoral.ok, true);

    const elderPastoralAccess = await checkPastoralEditorAccess(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
    );
    assert.equal(elderPastoralAccess.ok, true);
    assert.deepEqual(elderPastoralAccess.capabilities, {
      canEdit: true,
      canPublish: false,
      canWithdraw: false,
    });

    const elderBulletinAccess = await checkBulletinEditorAccess(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
    );
    assert.equal(elderBulletinAccess.ok, false);
    assert.equal(elderBulletinAccess.status, 403);
    assert.equal(elderBulletinAccess.code, "forbidden");

    // Comunicação confirma TOTP em Boletins, mas segue proibida de Pastoral
    const commEnrolPastoral = await startEditorialMfaEnrollment(
      db,
      commSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
      "pastoral",
    );
    assert.equal(commEnrolPastoral.ok, false);
    assert.equal(commEnrolPastoral.code, "forbidden");

    const commEnrolBulletins = await startEditorialMfaEnrollment(
      db,
      commSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
      "bulletins",
    );
    assert.equal(commEnrolBulletins.ok, true);
    const { code: commCode } = await generateTotp(
      decodeBase32(commEnrolBulletins.secretBase32),
      baseMs,
    );
    const commVerify = await verifyEditorialMfa(
      db,
      commSession,
      TEST_ENCRYPTION_KEY_HEX,
      commCode,
      baseMs,
      "bulletins",
    );
    assert.equal(commVerify.ok, true);

    const commBulletinAccess = await checkBulletinEditorAccess(
      db,
      commSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
    );
    assert.equal(commBulletinAccess.ok, true);

    const commPastoralAccess = await checkPastoralEditorAccess(
      db,
      commSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
    );
    assert.equal(commPastoralAccess.ok, false);
    assert.equal(commPastoralAccess.status, 403);
    assert.equal(commPastoralAccess.code, "forbidden");

    // Pastor confirma TOTP e tem publicação/retirada em pastoral e acesso a boletins
    const pastorEnrol = await startEditorialMfaEnrollment(
      db,
      pastorSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
      "pastoral",
    );
    assert.equal(pastorEnrol.ok, true);
    const { code: pastorCode } = await generateTotp(decodeBase32(pastorEnrol.secretBase32), baseMs);
    assert.equal(
      (
        await verifyEditorialMfa(
          db,
          pastorSession,
          TEST_ENCRYPTION_KEY_HEX,
          pastorCode,
          baseMs,
          "pastoral",
        )
      ).ok,
      true,
    );
    const pastorAccess = await checkPastoralEditorAccess(
      db,
      pastorSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
    );
    assert.equal(pastorAccess.ok, true);
    assert.deepEqual(pastorAccess.capabilities, {
      canEdit: true,
      canPublish: true,
      canWithdraw: true,
    });
    assert.equal(
      (await checkBulletinEditorAccess(db, pastorSession, TEST_ENCRYPTION_KEY_HEX, baseMs)).ok,
      true,
    );

    // Revogação do papel elder derruba imediatamente o acesso pastoral mesmo com sessão MFA vigente
    raw.prepare("UPDATE user_roles SET active = 0 WHERE user_id = 'u-elder'").run();
    const elderAfterRevoke = await checkPastoralEditorAccess(
      db,
      elderSession,
      TEST_ENCRYPTION_KEY_HEX,
      baseMs,
    );
    assert.equal(elderAfterRevoke.ok, false);
    assert.equal(elderAfterRevoke.code, "forbidden");

    // Diácono e presbítero com escopo permanecem negados
    assert.equal(
      (await checkPastoralEditorAccess(db, deaconSession, TEST_ENCRYPTION_KEY_HEX, baseMs)).ok,
      false,
    );
    assert.equal(
      (await checkPastoralEditorAccess(db, scopedElderSession, TEST_ENCRYPTION_KEY_HEX, baseMs)).ok,
      false,
    );
    assert.equal(
      (await getEditorialMfaStatus(db, adminSession, TEST_ENCRYPTION_KEY_HEX, baseMs, "pastoral"))
        .status,
      "needs_enrollment",
    );
  } finally {
    raw.close();
  }
});
