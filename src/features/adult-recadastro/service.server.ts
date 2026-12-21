import type { ActiveSessionContext } from "@/server/auth";
import {
  DECISION_FIELDS,
  type AdultConference,
  type AdultConferenceStatus,
  type AdultRecadastro,
  type AdultRecadastroDraft,
  type AdultRecadastroStage,
  type AssignmentState,
  type CandidateSnapshot,
  type ClosedHistoryItem,
  type ClosedHistoryPage,
  type ClosedResult,
  type CommunicantStatus,
  type ConferenceState,
  type CreatePersonResult,
  type DecisionField,
  type DecisionResult,
  type IdentityMethod,
  type MaritalStatus,
  type MembershipStatus,
  type OwnOfficialPerson,
  type PastoralAssignee,
  type PastoralAssigneeRole,
  type PastoralAssigneesPage,
  type PastoralAssignmentResult,
  type PastoralDetail,
  type PastoralQueueItem,
  type PastoralQueuePage,
  type PendingConferenceResult,
  type PendingConferenceStatus,
  type RecadastroNoticeItem,
  type ReopenResult,
  type RolPersonItem,
  type RolPersonSearchPage,
  type Sex,
} from "./types";
import {
  computeConferenceDueAt,
  isConferenceOverdue,
  isNotFutureDate,
  isValidAdultBirthDate,
  isValidCpf,
  isValidMaritalStatus,
  isValidSex,
  normalizeBrazilMobile,
  normalizeCpf,
} from "./validation";

export interface AdultRecadastroServiceDeps {
  db: D1Database;
  readSession: () => Promise<ActiveSessionContext | null>;
  now?: () => Date;
  beforeCommit?: (op: string) => Promise<void>;
}

interface ActorState {
  session: ActiveSessionContext;
  userId: string;
  fullName: string;
  isPastor: boolean;
  isElder: boolean;
  isPastoralReviewer: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXAMINED_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const MAX_REQUEST_BODY_BYTES = 32 * 1024;
const SNAPSHOT_TTL_MS = 15 * 60 * 1000;

const ALLOWED_DRAFT_KEYS = new Set([
  "fullName",
  "birthDate",
  "sex",
  "cpf",
  "mobile",
  "noPhone",
  "fullAddress",
  "maritalStatus",
  "childrenCount",
]);

const VALID_PENDING_STATUSES = new Set<PendingConferenceStatus>([
  "aguardando_conferencia",
  "duvida_pendente",
  "ajuste_solicitado",
]);

const VALID_CLOSED_RESULTS = new Set<ClosedResult>([
  "fechado_como_membro",
  "fechado_nao_efetivado",
]);

const VALID_IDENTITY_METHODS = new Set<IdentityMethod>([
  "personal_recognition",
  "document_checked",
  "institutional_information",
]);

const VALID_ASSIGNMENT_STATES = new Set<AssignmentState>([
  "unassigned",
  "assigned",
  "needs_reassignment",
]);

const VALID_MEMBERSHIP_STATUSES = new Set<MembershipStatus>(["a_conferir", "ativo", "inativo"]);

const MANDATORY_DECISION_FIELDS = new Set<DecisionField>([
  "full_name",
  "birth_date",
  "sex",
  "mobile_contact",
  "marital_status",
]);

const BASE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function jsonReply(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...BASE_HEADERS, ...extra } });
}

function errorReply(status: number, code: string, error: string): Response {
  return jsonReply({ error, code }, status);
}

function methodNotAllowed(allowed: string[]): Response {
  return new Response(null, {
    status: 405,
    headers: {
      ...BASE_HEADERS,
      Allow: allowed.join(", "),
    },
  });
}

function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

function hasValidSameOrigin(request: Request): boolean {
  const url = new URL(request.url);
  const originHeader = request.headers.get("origin");
  if (!originHeader || originHeader !== url.origin) return false;
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite !== null && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }
  return true;
}

async function readBoundedJson(
  request: Request,
  maxBytes = MAX_REQUEST_BODY_BYTES,
): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsed = Number(contentLength);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > maxBytes) {
      return { ok: false, status: parsed > maxBytes ? 413 : 400 };
    }
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      /* released */
    }
  }

  if (total === 0) return { ok: false, status: 400 };

  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(buffer)) };
  } catch {
    return { ok: false, status: 400 };
  }
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? "");
}

function escapeLikePattern(term: string): string {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url32(token: string): Uint8Array<ArrayBuffer> | null {
  if (!EXAMINED_TOKEN_RE.test(token)) return null;
  const padded = token.replace(/-/g, "+").replace(/_/g, "/") + "=";
  try {
    const binary = atob(padded);
    if (binary.length !== 32) return null;
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (toBase64Url(bytes) !== token) return null;
    return bytes;
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256HexBytes(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return bytesToHex(new Uint8Array(digest));
}

async function sha256HexText(text: string): Promise<string> {
  return sha256HexBytes(new TextEncoder().encode(text));
}

async function hmacSha256Hex(keyBytes: Uint8Array<ArrayBuffer>, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return bytesToHex(new Uint8Array(sig));
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function examinedAtom(type: string, value: string | null): string {
  if (value === null) return `${type}:N;`;
  const byteLen = new TextEncoder().encode(value).byteLength;
  return `${type}:${byteLen}:${value};`;
}

function buildSnapshotMaterial(input: {
  actorId: string;
  declarationId: string;
  cycleId: string;
  submissionId: string;
  personId: string;
  stateRevision: number;
  assignmentRevision: number;
  fullName: string;
  birthDate: string | null;
  membershipPresent: boolean;
  membershipStatus: MembershipStatus;
  detailsPresent: boolean;
  sex: string | null;
  cpf: string | null;
  mobile: string | null;
  noPhone: boolean | null;
  fullAddress: string | null;
  maritalStatus: string | null;
  childrenCount: number | null;
  chosenAccountId: string | null;
  declarationAccountId: string | null;
  accountPersonId: string | null;
}): string {
  return (
    "v1;" +
    [
      examinedAtom("uuid", input.actorId),
      examinedAtom("uuid", input.declarationId),
      examinedAtom("uuid", input.cycleId),
      examinedAtom("uuid", input.submissionId),
      examinedAtom("uuid", input.personId),
      examinedAtom("bigint", String(input.stateRevision)),
      examinedAtom("integer", String(input.assignmentRevision)),
      examinedAtom("text", input.fullName),
      examinedAtom("date", input.birthDate),
      examinedAtom("boolean", String(input.membershipPresent)),
      examinedAtom("membership_status", input.membershipStatus),
      examinedAtom("boolean", String(input.detailsPresent)),
      examinedAtom("sex", input.sex),
      examinedAtom("cpf", input.cpf),
      examinedAtom("mobile", input.mobile),
      examinedAtom("boolean", input.noPhone === null ? null : String(input.noPhone)),
      examinedAtom("address", input.fullAddress),
      examinedAtom("marital_status", input.maritalStatus),
      examinedAtom("integer", input.childrenCount === null ? null : String(input.childrenCount)),
      examinedAtom("uuid", input.chosenAccountId),
      examinedAtom("uuid", input.declarationAccountId),
      examinedAtom("uuid", input.accountPersonId),
    ].join("")
  );
}

function activeGlobalPastoralRoleSql(userExpr: string): string {
  return `EXISTS (
    SELECT 1
    FROM users ru
    JOIN profiles rp ON rp.id = ru.id
    JOIN user_roles ur ON ur.user_id = ru.id
    WHERE ru.id = ${userExpr}
      AND ru.active = 1
      AND ru.email_verified_at IS NOT NULL
      AND rp.active = 1
      AND ur.active = 1
      AND ur.scope_type IS NULL
      AND ur.scope_id IS NULL
      AND ur.role IN ('pastor', 'elder')
  )`;
}

function parseDraftPayloadFromServer(
  rawObj: Record<string, unknown>,
  now: Date,
): { ok: true; draft: AdultRecadastroDraft } | { ok: false; message: string } {
  for (const key of Object.keys(rawObj)) {
    if (!ALLOWED_DRAFT_KEYS.has(key)) {
      return { ok: false, message: "Campo não permitido no rascunho." };
    }
  }

  if (typeof rawObj.fullName !== "string") {
    return { ok: false, message: "Informe o nome completo." };
  }
  const fullName = rawObj.fullName.trim();
  if (fullName.length < 1 || fullName.length > 255) {
    return { ok: false, message: "Informe o nome (até 255 caracteres)." };
  }

  let birthDate: string | null = null;
  if (rawObj.birthDate !== undefined && rawObj.birthDate !== null) {
    if (typeof rawObj.birthDate !== "string") {
      return { ok: false, message: "Data de nascimento inválida." };
    }
    const trimmed = rawObj.birthDate.trim();
    if (trimmed.length > 0) {
      if (!isValidAdultBirthDate(trimmed, now)) {
        return { ok: false, message: "Informe uma data válida de pessoa adulta." };
      }
      birthDate = trimmed;
    }
  }

  let sex: Sex | null = null;
  if (rawObj.sex !== undefined && rawObj.sex !== null) {
    if (typeof rawObj.sex !== "string") return { ok: false, message: "Sexo inválido." };
    const trimmed = rawObj.sex.trim();
    if (trimmed.length > 0) {
      if (!isValidSex(trimmed)) return { ok: false, message: "Selecione o sexo." };
      sex = trimmed;
    }
  }

  let cpf: string | null = null;
  if (rawObj.cpf !== undefined && rawObj.cpf !== null) {
    if (typeof rawObj.cpf !== "string") return { ok: false, message: "CPF inválido." };
    const parsedCpf = normalizeCpf(rawObj.cpf);
    if (!parsedCpf.ok) return { ok: false, message: "Confira o CPF informado." };
    cpf = parsedCpf.value;
  }

  if (rawObj.noPhone !== undefined && typeof rawObj.noPhone !== "boolean") {
    return { ok: false, message: "Declaração de celular inválida." };
  }
  const noPhone = Boolean(rawObj.noPhone);

  let mobile: string | null = null;
  if (rawObj.mobile !== undefined && rawObj.mobile !== null) {
    if (typeof rawObj.mobile !== "string") return { ok: false, message: "Celular inválido." };
    const parsedMobile = normalizeBrazilMobile(rawObj.mobile);
    if (!parsedMobile.ok) {
      return { ok: false, message: "Informe um celular brasileiro com DDD e nove dígitos." };
    }
    mobile = parsedMobile.value;
  }

  if (noPhone && mobile !== null) {
    return { ok: false, message: "Apague o número para declarar que não possui celular." };
  }

  let fullAddress: string | null = null;
  if (rawObj.fullAddress !== undefined && rawObj.fullAddress !== null) {
    if (typeof rawObj.fullAddress !== "string") {
      return { ok: false, message: "Endereço inválido." };
    }
    const trimmed = rawObj.fullAddress.trim();
    if (trimmed.length > 500)
      return { ok: false, message: "Endereço deve ter até 500 caracteres." };
    fullAddress = trimmed.length > 0 ? trimmed : null;
  }

  let maritalStatus: MaritalStatus | null = null;
  if (rawObj.maritalStatus !== undefined && rawObj.maritalStatus !== null) {
    if (typeof rawObj.maritalStatus !== "string") {
      return { ok: false, message: "Estado civil inválido." };
    }
    const trimmed = rawObj.maritalStatus.trim();
    if (trimmed.length > 0) {
      if (!isValidMaritalStatus(trimmed)) {
        return { ok: false, message: "Selecione o estado civil." };
      }
      maritalStatus = trimmed;
    }
  }

  let childrenCount: number | null = null;
  if (rawObj.childrenCount !== undefined && rawObj.childrenCount !== null) {
    if (
      typeof rawObj.childrenCount !== "number" ||
      !Number.isSafeInteger(rawObj.childrenCount) ||
      rawObj.childrenCount < 0 ||
      rawObj.childrenCount > 2_147_483_647
    ) {
      return { ok: false, message: "Quantidade de filhos inválida." };
    }
    childrenCount = rawObj.childrenCount;
  }

  return {
    ok: true,
    draft: {
      fullName,
      birthDate,
      sex,
      cpf,
      mobile,
      noPhone,
      fullAddress,
      maritalStatus,
      childrenCount,
    },
  };
}

function parseStoredSubmissionPayload(payloadJson: string): AdultRecadastroDraft | null {
  try {
    const raw = JSON.parse(payloadJson) as Record<string, unknown>;
    if (!raw || typeof raw !== "object") return null;
    if (typeof raw.full_name !== "string" || !raw.full_name.trim()) return null;
    return {
      fullName: raw.full_name,
      birthDate: typeof raw.birth_date === "string" ? raw.birth_date : null,
      sex: typeof raw.sex === "string" && isValidSex(raw.sex) ? raw.sex : null,
      cpf: typeof raw.cpf === "string" ? raw.cpf : null,
      mobile: typeof raw.mobile === "string" ? raw.mobile : null,
      noPhone: Boolean(raw.no_phone),
      fullAddress: typeof raw.full_address === "string" ? raw.full_address : null,
      maritalStatus:
        typeof raw.marital_status === "string" && isValidMaritalStatus(raw.marital_status)
          ? raw.marital_status
          : null,
      childrenCount: typeof raw.children_count === "number" ? raw.children_count : null,
    };
  } catch {
    return null;
  }
}

function serializeSubmissionPayload(draft: AdultRecadastroDraft): string {
  return JSON.stringify({
    full_name: draft.fullName,
    birth_date: draft.birthDate,
    sex: draft.sex,
    cpf: draft.cpf,
    mobile: draft.mobile,
    no_phone: draft.noPhone,
    full_address: draft.fullAddress,
    marital_status: draft.maritalStatus,
    children_count: draft.childrenCount,
  });
}

function isSameDraft(a: AdultRecadastroDraft, b: AdultRecadastroDraft): boolean {
  return (
    a.fullName === b.fullName &&
    a.birthDate === b.birthDate &&
    a.sex === b.sex &&
    a.cpf === b.cpf &&
    a.mobile === b.mobile &&
    a.noPhone === b.noPhone &&
    a.fullAddress === b.fullAddress &&
    a.maritalStatus === b.maritalStatus &&
    a.childrenCount === b.childrenCount
  );
}

export function createAdultRecadastroService(deps: AdultRecadastroServiceDeps) {
  const getNow = () => deps.now?.() ?? new Date();
  const effectiveTimeSql = deps.now
    ? "?"
    : "MAX(?, CAST(ROUND(unixepoch('subsec') * 1000) AS INTEGER))";

  const liveSessionSql = `EXISTS (
    SELECT 1
    FROM sessions sess
    JOIN users su ON su.id = sess.user_id
    JOIN profiles sp ON sp.id = su.id
    WHERE sess.token_hash = ?
      AND sess.user_id = ?
      AND sess.expires_at > ${effectiveTimeSql}
      AND su.active = 1
      AND su.email_verified_at IS NOT NULL
      AND sp.active = 1
  )`;

  function assertLiveSessionStmt(actor: ActorState, commitNowMs: number) {
    return deps.db
      .prepare(
        `INSERT INTO adult_recadastro_tx_guards (ok, code)
         SELECT CASE WHEN ${liveSessionSql} THEN 1 ELSE 0 END, 'SESSION'`,
      )
      .bind(actor.session.tokenHash, actor.userId, commitNowMs);
  }

  function assertPastoralReviewerStmt(userId: string) {
    return deps.db
      .prepare(
        `INSERT INTO adult_recadastro_tx_guards (ok, code)
         SELECT CASE WHEN ${activeGlobalPastoralRoleSql("?")} THEN 1 ELSE 0 END, 'AUTHZ'`,
      )
      .bind(userId);
  }

  async function resolveLiveActor(nowMs: number): Promise<ActorState | null> {
    const session = await deps.readSession();
    if (!session) return null;

    const live = await deps.db
      .prepare(
        `SELECT u.id, p.full_name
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
      .first<{ id: string; full_name: string }>();

    if (!live) return null;

    const { results: roleRows } = await deps.db
      .prepare(
        `SELECT role
         FROM user_roles
         WHERE user_id = ?
           AND active = 1
           AND scope_type IS NULL
           AND scope_id IS NULL`,
      )
      .bind(live.id)
      .all<{ role: string }>();

    const roleSet = new Set(roleRows.map((row) => row.role));
    const isPastor = roleSet.has("pastor");
    const isElder = roleSet.has("elder");

    return {
      session,
      userId: live.id,
      fullName: live.full_name,
      isPastor,
      isElder,
      isPastoralReviewer: isPastor || isElder,
    };
  }

  function unauthenticatedReply(): Response {
    return errorReply(
      401,
      "401",
      "Sua conta precisa estar ativa, autenticada e com e-mail confirmado para acessar o recadastro.",
    );
  }

  function pastoralDeniedReply(): Response {
    return errorReply(
      403,
      "42501",
      "A consulta pastoral exige perfil ativo e papel global de pastor ou presbítero ativo.",
    );
  }

  function ensureSameOriginOrReply(request: Request): Response | null {
    if (!hasValidSameOrigin(request)) {
      return errorReply(403, "42501", "Origem da requisição inválida.");
    }
    return null;
  }

  async function readMyDeclarationRecord(
    userId: string,
    nowMs: number,
  ): Promise<AdultRecadastro | null> {
    const row = await deps.db
      .prepare(
        `SELECT
           d.id,
           d.draft_revision,
           d.created_at,
           d.last_user_edit_at,
           d.first_submitted_at,
           d.latest_submission_id,
           f.full_name,
           f.birth_date,
           f.sex,
           f.cpf,
           f.mobile,
           f.no_phone,
           f.full_address,
           f.marital_status,
           f.children_count,
           v.id AS sub_id,
           v.submission_number AS sub_number,
           v.draft_revision AS sub_draft_revision,
           v.declared_by_account_uuid AS sub_declared_by,
           v.submitted_at AS sub_submitted_at,
           s.payload_json AS sub_payload_json,
           c.id AS cycle_id,
           c.status AS cycle_status,
           c.state_revision AS cycle_state_revision,
           x.decided_at AS cycle_decided_at
         FROM adult_declarations d
         JOIN adult_declaration_drafts f ON f.declaration_id = d.id
         LEFT JOIN adult_declaration_versions v
           ON v.id = d.latest_submission_id AND v.declaration_id = d.id
         LEFT JOIN adult_declaration_submission_payloads s
           ON s.submission_id = v.id
         LEFT JOIN adult_conference_cycles c
           ON c.declaration_id = d.id AND c.is_current = 1
         LEFT JOIN adult_conference_decisions x
           ON x.cycle_id = c.id
         WHERE d.account_id = ?
         LIMIT 1`,
      )
      .bind(userId)
      .first<{
        id: string;
        draft_revision: number;
        created_at: string;
        last_user_edit_at: string;
        first_submitted_at: string | null;
        latest_submission_id: string | null;
        full_name: string;
        birth_date: string | null;
        sex: Sex | null;
        cpf: string | null;
        mobile: string | null;
        no_phone: number;
        full_address: string | null;
        marital_status: MaritalStatus | null;
        children_count: number | null;
        sub_id: string | null;
        sub_number: number | null;
        sub_draft_revision: number | null;
        sub_declared_by: string | null;
        sub_submitted_at: string | null;
        sub_payload_json: string | null;
        cycle_id: string | null;
        cycle_status: AdultConferenceStatus | null;
        cycle_state_revision: number | null;
        cycle_decided_at: string | null;
      }>();

    if (!row) return null;

    const draft: AdultRecadastroDraft = {
      fullName: row.full_name,
      birthDate: row.birth_date,
      sex: row.sex,
      cpf: row.cpf,
      mobile: row.mobile,
      noPhone: Boolean(row.no_phone),
      fullAddress: row.full_address,
      maritalStatus: row.marital_status,
      childrenCount: row.children_count,
    };

    const parsedSubPayload = row.sub_payload_json
      ? parseStoredSubmissionPayload(row.sub_payload_json)
      : null;

    const latestSubmission =
      row.sub_id &&
      row.sub_number !== null &&
      row.sub_draft_revision !== null &&
      row.sub_declared_by &&
      row.sub_submitted_at &&
      parsedSubPayload
        ? {
            id: row.sub_id,
            submissionNumber: row.sub_number,
            draftRevision: row.sub_draft_revision,
            declaredByAccountUuid: row.sub_declared_by,
            submittedAt: row.sub_submitted_at,
            payload: parsedSubPayload,
          }
        : null;

    let stage: AdultRecadastroStage = "draft";
    if (latestSubmission) {
      stage = row.draft_revision > latestSubmission.draftRevision ? "revision_draft" : "submitted";
    }

    let conference: AdultConference | null = null;
    if (latestSubmission && row.cycle_id && row.cycle_status && row.cycle_state_revision !== null) {
      const closed =
        row.cycle_status === "fechado_como_membro" || row.cycle_status === "fechado_nao_efetivado";
      conference = {
        cycleId: row.cycle_id,
        status: row.cycle_status,
        stateRevision: row.cycle_state_revision,
        canSaveSubmit: !closed,
        decidedAt: closed ? row.cycle_decided_at : null,
      };
    }

    return {
      id: row.id,
      draftRevision: row.draft_revision,
      stage,
      createdAt: row.created_at,
      lastUserEditAt: row.last_user_edit_at,
      firstSubmittedAt: row.first_submitted_at,
      dueAt: row.first_submitted_at ? computeConferenceDueAt(row.first_submitted_at) : null,
      isOverdue: row.first_submitted_at
        ? isConferenceOverdue(row.first_submitted_at, nowMs)
        : false,
      draft,
      latestSubmission,
      conference,
    };
  }

  async function handleMyDeclaration(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const nowMs = getNow().getTime();
    const actor = await resolveLiveActor(nowMs);
    if (!actor) return unauthenticatedReply();

    const record = await readMyDeclarationRecord(actor.userId, nowMs);
    return jsonReply({ declaration: record });
  }

  async function handleSaveMyDraft(request: Request): Promise<Response> {
    if (request.method !== "PUT") return methodNotAllowed(["PUT"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const now = getNow();
    const actor = await resolveLiveActor(now.getTime());
    if (!actor) return unauthenticatedReply();

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) {
      return errorReply(parsedBody.status, "22023", "Corpo da requisição inválido.");
    }
    const body = asObject(parsedBody.value);
    if (!body) return errorReply(400, "22023", "Rascunho inválido.");

    const expectedVersion = body.expectedVersion;
    if (
      typeof expectedVersion !== "number" ||
      !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 0
    ) {
      return errorReply(400, "22023", "Versão esperada do rascunho inválida.");
    }

    const payloadObj = asObject(body.payload);
    if (!payloadObj) return errorReply(400, "22023", "Dados do rascunho inválidos.");

    const validated = parseDraftPayloadFromServer(payloadObj, now);
    if (!validated.ok) {
      return errorReply(400, "22023", validated.message);
    }
    const draft = validated.draft;

    const existing = await readMyDeclarationRecord(actor.userId, now.getTime());
    if (existing?.conference && !existing.conference.canSaveSubmit) {
      return errorReply(
        409,
        "40001",
        "Conferência encerrada. Novas correções dependem de reabertura pastoral.",
      );
    }

    if (!existing) {
      if (expectedVersion !== 0) {
        return errorReply(
          409,
          "40001",
          "O rascunho mudou em outra sessão. Recarregue os dados antes de continuar.",
        );
      }

      await deps.beforeCommit?.("saveFirstDraft");

      const commitNow = getNow();
      const commitNowIso = commitNow.toISOString();
      const commitNowMs = commitNow.getTime();
      const declarationId = crypto.randomUUID();

      try {
        await deps.db.batch([
          assertLiveSessionStmt(actor, commitNowMs),
          deps.db
            .prepare(
              `INSERT INTO adult_declarations (
                 id, account_id, created_by_account_uuid, draft_revision, created_at, last_user_edit_at
               ) VALUES (?, ?, ?, 1, ?, ?)`,
            )
            .bind(declarationId, actor.userId, actor.userId, commitNowIso, commitNowIso),
          deps.db
            .prepare(
              `INSERT INTO adult_declaration_drafts (
                 declaration_id, full_name, birth_date, sex, cpf, mobile, no_phone,
                 full_address, marital_status, children_count
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              declarationId,
              draft.fullName,
              draft.birthDate,
              draft.sex,
              draft.cpf,
              draft.mobile,
              draft.noPhone ? 1 : 0,
              draft.fullAddress,
              draft.maritalStatus,
              draft.childrenCount,
            ),
          deps.db
            .prepare(
              `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
               VALUES (?, 'recadastro.draft_saved', 'adult_declaration', ?, '{}')`,
            )
            .bind(actor.userId, declarationId),
        ]);
      } catch (error) {
        const msg = errorMessageOf(error);
        if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
        if (/UNIQUE constraint failed: adult_declarations\.account_id/i.test(msg)) {
          return errorReply(
            409,
            "40001",
            "Declaração criada em outra sessão. Recarregue os dados antes de continuar.",
          );
        }
        throw error;
      }

      const fresh = await readMyDeclarationRecord(actor.userId, getNow().getTime());
      return jsonReply({ declaration: fresh });
    }

    if (existing.draftRevision !== expectedVersion) {
      return errorReply(
        409,
        "40001",
        "O rascunho mudou em outra sessão. Recarregue os dados antes de continuar.",
      );
    }

    if (isSameDraft(existing.draft, draft)) {
      return jsonReply({ declaration: existing });
    }

    await deps.beforeCommit?.("saveDraft");

    const commitNow = getNow();
    const commitNowIso = commitNow.toISOString();
    const commitNowMs = commitNow.getTime();

    try {
      await deps.db.batch([
        assertLiveSessionStmt(actor, commitNowMs),
        deps.db
          .prepare(
            `INSERT INTO adult_recadastro_tx_guards (ok, code)
             SELECT CASE WHEN EXISTS (
               SELECT 1
               FROM adult_declarations d
               WHERE d.id = ?
                 AND d.account_id = ?
                 AND d.draft_revision = ?
                 AND NOT EXISTS (
                   SELECT 1
                   FROM adult_conference_cycles c
                   WHERE c.declaration_id = d.id
                     AND c.is_current = 1
                     AND c.status IN ('fechado_como_membro', 'fechado_nao_efetivado')
                 )
             ) THEN 1 ELSE 0 END, 'CONFLICT'`,
          )
          .bind(existing.id, actor.userId, expectedVersion),
        deps.db
          .prepare(
            `UPDATE adult_declaration_drafts
             SET full_name = ?, birth_date = ?, sex = ?, cpf = ?, mobile = ?,
                 no_phone = ?, full_address = ?, marital_status = ?, children_count = ?
             WHERE declaration_id = ?`,
          )
          .bind(
            draft.fullName,
            draft.birthDate,
            draft.sex,
            draft.cpf,
            draft.mobile,
            draft.noPhone ? 1 : 0,
            draft.fullAddress,
            draft.maritalStatus,
            draft.childrenCount,
            existing.id,
          ),
        deps.db
          .prepare(
            `UPDATE adult_declarations
             SET draft_revision = draft_revision + 1, last_user_edit_at = ?
             WHERE id = ? AND draft_revision = ?`,
          )
          .bind(commitNowIso, existing.id, expectedVersion),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             VALUES (?, 'recadastro.draft_saved', 'adult_declaration', ?, '{}')`,
          )
          .bind(actor.userId, existing.id),
      ]);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_CONFLICT")) {
        return errorReply(
          409,
          "40001",
          "O rascunho mudou ou a conferência foi encerrada em outra sessão. Recarregue os dados antes de continuar.",
        );
      }
      throw error;
    }

    const fresh = await readMyDeclarationRecord(actor.userId, getNow().getTime());
    return jsonReply({ declaration: fresh });
  }

  async function handleSubmitMyDeclaration(request: Request): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const now = getNow();
    const actor = await resolveLiveActor(now.getTime());
    if (!actor) return unauthenticatedReply();

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) {
      return errorReply(parsedBody.status, "22023", "Corpo da requisição inválido.");
    }
    const body = asObject(parsedBody.value);
    const expectedVersion = body?.expectedVersion;
    if (
      typeof expectedVersion !== "number" ||
      !Number.isSafeInteger(expectedVersion) ||
      expectedVersion < 1
    ) {
      return errorReply(400, "22023", "Versão esperada do rascunho inválida.");
    }

    const existing = await readMyDeclarationRecord(actor.userId, now.getTime());
    if (!existing) {
      return errorReply(404, "P0002", "Rascunho não encontrado.");
    }
    if (existing.conference && !existing.conference.canSaveSubmit) {
      return errorReply(409, "40001", "Conferência encerrada; reabertura pastoral necessária.");
    }
    if (existing.draftRevision !== expectedVersion) {
      return errorReply(
        409,
        "40001",
        "O rascunho mudou em outra sessão. Recarregue os dados antes de continuar.",
      );
    }
    if (
      existing.latestSubmission &&
      existing.latestSubmission.draftRevision === existing.draftRevision
    ) {
      return jsonReply({ declaration: existing });
    }

    const { draft } = existing;
    if (
      !draft.fullName.trim() ||
      !draft.birthDate ||
      !isValidAdultBirthDate(draft.birthDate, now) ||
      !draft.sex ||
      !draft.maritalStatus ||
      (!draft.mobile && !draft.noPhone) ||
      (draft.mobile && draft.noPhone)
    ) {
      return errorReply(
        400,
        "22023",
        "Preencha todos os campos obrigatórios para envio (nome, nascimento adulto, sexo, estado civil e celular ou declaração de ausência).",
      );
    }

    await deps.beforeCommit?.("submitDeclaration");

    const commitNow = getNow();
    const commitNowIso = commitNow.toISOString();
    const commitNowMs = commitNow.getTime();
    const nextSubmissionId = crypto.randomUUID();
    const nextSubmissionNumber = (existing.latestSubmission?.submissionNumber ?? 0) + 1;
    const isFirstSubmission = existing.latestSubmission === null;
    const firstCycleId = crypto.randomUUID();
    const payloadJson = serializeSubmissionPayload(draft);

    const statements: D1PreparedStatement[] = [
      assertLiveSessionStmt(actor, commitNowMs),
      deps.db
        .prepare(
          `INSERT INTO adult_recadastro_tx_guards (ok, code)
           SELECT CASE WHEN EXISTS (
             SELECT 1
             FROM adult_declarations d
             WHERE d.id = ?
               AND d.account_id = ?
               AND d.draft_revision = ?
               AND (
                 (? = 1 AND d.latest_submission_id IS NULL)
                 OR (? = 0 AND d.latest_submission_id = ?)
               )
               AND NOT EXISTS (
                 SELECT 1
                 FROM adult_conference_cycles c
                 WHERE c.declaration_id = d.id
                   AND c.is_current = 1
                   AND c.status IN ('fechado_como_membro', 'fechado_nao_efetivado')
               )
           ) THEN 1 ELSE 0 END, 'CONFLICT'`,
        )
        .bind(
          existing.id,
          actor.userId,
          expectedVersion,
          isFirstSubmission ? 1 : 0,
          isFirstSubmission ? 1 : 0,
          existing.latestSubmission?.id ?? null,
        ),
      deps.db
        .prepare(
          `INSERT INTO adult_declaration_versions (
             id, declaration_id, submission_number, draft_revision, declared_by_account_uuid, submitted_at
           ) VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          nextSubmissionId,
          existing.id,
          nextSubmissionNumber,
          expectedVersion,
          actor.userId,
          commitNowIso,
        ),
      deps.db
        .prepare(
          `INSERT INTO adult_declaration_submission_payloads (submission_id, payload_json)
           VALUES (?, ?)`,
        )
        .bind(nextSubmissionId, payloadJson),
      deps.db
        .prepare(
          `UPDATE adult_declarations
           SET latest_submission_id = ?,
               first_submitted_at = COALESCE(first_submitted_at, ?)
           WHERE id = ? AND draft_revision = ?`,
        )
        .bind(nextSubmissionId, commitNowIso, existing.id, expectedVersion),
    ];

    if (isFirstSubmission) {
      statements.push(
        deps.db
          .prepare(
            `INSERT INTO adult_conference_cycles (
               id, declaration_id, cycle_number, opened_at, is_current, status, state_revision
             ) VALUES (?, ?, 1, ?, 1, 'aguardando_conferencia', 1)`,
          )
          .bind(firstCycleId, existing.id, commitNowIso),
      );
    } else {
      statements.push(
        deps.db
          .prepare(
            `UPDATE adult_conference_cycles
             SET status = 'aguardando_conferencia', state_revision = state_revision + 1
             WHERE declaration_id = ?
               AND is_current = 1
               AND status = 'ajuste_solicitado'`,
          )
          .bind(existing.id),
      );
    }

    statements.push(
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           VALUES (?, 'recadastro.provisional_submitted', 'adult_declaration', ?, ?)`,
        )
        .bind(
          actor.userId,
          existing.id,
          JSON.stringify({
            submission_id: nextSubmissionId,
            submission_number: nextSubmissionNumber,
          }),
        ),
    );

    try {
      await deps.db.batch(statements);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_CONFLICT") || /UNIQUE constraint failed/i.test(msg)) {
        return errorReply(
          409,
          "40001",
          "O rascunho ou a conferência mudou em outra sessão. Recarregue os dados antes de continuar.",
        );
      }
      throw error;
    }

    const fresh = await readMyDeclarationRecord(actor.userId, getNow().getTime());
    return jsonReply({ declaration: fresh });
  }

  async function handleMyOfficialPerson(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const now = getNow();
    const actor = await resolveLiveActor(now.getTime());
    if (!actor) return unauthenticatedReply();

    // Resolve EXCLUSIVAMENTE pelo vínculo confirmado do UID autenticado.
    // Nunca infere identidade por nome, e-mail ou CPF.
    const row = await deps.db
      .prepare(
        `SELECT
           l.id AS link_id,
           p.id AS person_id,
           p.institutional_revision,
           p.full_name,
           p.birth_date,
           m.status AS membership_status,
           c.official_status AS communicant_official_status,
           d.sex,
           d.cpf,
           d.mobile,
           d.no_phone,
           d.full_address,
           d.marital_status,
           d.children_count,
           a.official_admission_text,
           a.official_admission_date,
           a.reviewed_at AS admission_reviewed_at,
           EXISTS (
             SELECT 1
             FROM adult_conference_cpf_withdrawal_intents ci
             WHERE ci.person_id = p.id AND ci.state = 'pending'
           ) AS cpf_withdrawal_pending
         FROM person_account_links l
         JOIN persons p ON p.id = l.person_id
         JOIN person_membership m ON m.person_id = p.id
         JOIN person_communicant_status c ON c.person_id = p.id
         LEFT JOIN person_adult_details d ON d.person_id = p.id
         LEFT JOIN person_institutional_admission a ON a.person_id = p.id
         WHERE l.account_id = ?
           AND l.status = 'confirmed'
         LIMIT 1`,
      )
      .bind(actor.userId)
      .first<{
        link_id: string;
        person_id: string;
        institutional_revision: number;
        full_name: string;
        birth_date: string | null;
        membership_status: MembershipStatus;
        communicant_official_status: CommunicantStatus;
        sex: Sex | null;
        cpf: string | null;
        mobile: string | null;
        no_phone: number | null;
        full_address: string | null;
        marital_status: MaritalStatus | null;
        children_count: number | null;
        official_admission_text: string | null;
        official_admission_date: string | null;
        admission_reviewed_at: string | null;
        cpf_withdrawal_pending: number;
      }>();

    if (!row) {
      return errorReply(
        403,
        "42501",
        "A consulta da ficha oficial exige um vínculo confirmado pela equipe pastoral.",
      );
    }

    const person: OwnOfficialPerson = {
      personId: row.person_id,
      linkId: row.link_id,
      institutionalRevision: row.institutional_revision,
      fullName: row.full_name,
      birthDate: row.birth_date,
      membershipStatus: row.membership_status,
      communicantOfficialStatus: row.communicant_official_status,
      details: {
        sex: row.sex,
        cpf: row.cpf,
        mobile: row.mobile,
        noPhone: row.no_phone === null ? null : Boolean(row.no_phone),
        fullAddress: row.full_address,
        maritalStatus: row.marital_status,
        childrenCount: row.children_count,
      },
      officialAdmission: {
        text: row.official_admission_text,
        date: row.official_admission_date,
        reviewedAt: row.admission_reviewed_at,
      },
      cpfWithdrawalPending: Boolean(row.cpf_withdrawal_pending),
      canEditAdult: Boolean(row.birth_date && isValidAdultBirthDate(row.birth_date, now)),
    };

    return jsonReply({ person });
  }

  async function handleNotices(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "PATCH") {
      return methodNotAllowed(["GET", "PATCH"]);
    }
    const now = getNow();
    const actor = await resolveLiveActor(now.getTime());
    if (!actor) return unauthenticatedReply();

    if (request.method === "GET") {
      const { results } = await deps.db
        .prepare(
          `SELECT id, title, body, target_path, read_at, created_at
           FROM notifications
           WHERE user_id = ?
             AND event_type = 'adult_cadastro_changed' AND ${liveSessionSql}
           ORDER BY created_at DESC, id DESC
           LIMIT 25`,
        )
        .bind(actor.userId, actor.session.tokenHash, actor.userId, now.getTime())
        .all<{
          id: string;
          title: string;
          body: string | null;
          target_path: string | null;
          read_at: string | null;
          created_at: string;
        }>();

      const items: RecadastroNoticeItem[] = results.map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body ?? "",
        targetPath: row.target_path || "/dashboard/meus-dados",
        read: Boolean(row.read_at),
        createdAt: row.created_at,
      }));
      return jsonReply({ items });
    }

    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim() ?? "";
    if (!isValidUuid(id)) {
      return errorReply(400, "22023", "Identificador de aviso inválido.");
    }

    const result = await deps.db
      .prepare(
        `UPDATE notifications
         SET read_at = COALESCE(read_at, ?)
         WHERE id = ?
           AND user_id = ?
           AND event_type = 'adult_cadastro_changed' AND ${liveSessionSql}`,
      )
      .bind(
        now.toISOString(),
        id,
        actor.userId,
        actor.session.tokenHash,
        actor.userId,
        now.getTime(),
      )
      .run();

    if ((result.meta.changes ?? 0) === 0) {
      return errorReply(404, "P0002", "Aviso não encontrado.");
    }
    return jsonReply({ ok: true });
  }

  async function handlePastoralAccess(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    return jsonReply({
      userId: actor.userId,
      fullName: actor.fullName,
      isPastoralReviewer: actor.isPastoralReviewer,
    });
  }

  async function handlePastoralQueue(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const nowMs = getNow().getTime();
    const actor = await resolveLiveActor(nowMs);
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();

    const url = new URL(request.url);
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "25");
    const stateParam = url.searchParams.get("assignmentState")?.trim() || null;

    if (
      !Number.isSafeInteger(pageRaw) ||
      pageRaw < 1 ||
      pageRaw > 10000 ||
      !Number.isSafeInteger(pageSizeRaw) ||
      pageSizeRaw < 1 ||
      pageSizeRaw > 50 ||
      (stateParam !== null && !VALID_ASSIGNMENT_STATES.has(stateParam as AssignmentState))
    ) {
      return errorReply(400, "22023", "Filtro ou paginação inválidos.");
    }

    const assigneeEligibleSql = activeGlobalPastoralRoleSql("a.assigned_to_account_uuid");
    const baseCte = `
      WITH queue AS (
        SELECT
          d.id AS declaration_id,
          d.first_submitted_at,
          d.latest_submission_id,
          v.submission_number,
          v.submitted_at,
          s.payload_json,
          a.assigned_to_account_uuid,
          c.id AS cycle_id,
          c.status AS conference_status,
          c.state_revision,
          COALESCE(a.revision, 0) AS assignment_revision,
          CASE
            WHEN a.declaration_id IS NULL THEN 'unassigned'
            WHEN ${assigneeEligibleSql} THEN 'assigned'
            ELSE 'needs_reassignment'
          END AS assignment_state
        FROM adult_declarations d
        JOIN adult_declaration_versions v
          ON v.declaration_id = d.id AND v.id = d.latest_submission_id
        LEFT JOIN adult_declaration_submission_payloads s
          ON s.submission_id = v.id
        JOIN adult_conference_cycles c
          ON c.declaration_id = d.id
          AND c.is_current = 1
          AND c.status IN ('aguardando_conferencia', 'duvida_pendente', 'ajuste_solicitado')
        LEFT JOIN adult_pastoral_assignments a
          ON a.declaration_id = d.id
        WHERE d.latest_submission_id IS NOT NULL
      ), filtered AS (
        SELECT * FROM queue
        WHERE (? IS NULL OR assignment_state = ?)
      )`;

    const totalRow = await deps.db
      .prepare(`${baseCte} SELECT COUNT(*) AS total FROM filtered`)
      .bind(stateParam, stateParam)
      .first<{ total: number }>();

    const { results } = await deps.db
      .prepare(
        `${baseCte}
         SELECT * FROM filtered
         ORDER BY first_submitted_at ASC, declaration_id ASC
         LIMIT ? OFFSET ?`,
      )
      .bind(stateParam, stateParam, pageSizeRaw, (pageRaw - 1) * pageSizeRaw)
      .all<{
        declaration_id: string;
        first_submitted_at: string;
        latest_submission_id: string;
        submission_number: number;
        submitted_at: string;
        payload_json: string | null;
        assigned_to_account_uuid: string | null;
        cycle_id: string;
        conference_status: PendingConferenceStatus;
        state_revision: number;
        assignment_revision: number;
        assignment_state: AssignmentState;
      }>();

    const items: PastoralQueueItem[] = results.map((row) => {
      const parsed = row.payload_json ? parseStoredSubmissionPayload(row.payload_json) : null;
      return {
        declarationId: row.declaration_id,
        latestSubmissionId: row.latest_submission_id,
        submissionNumber: row.submission_number,
        submittedAt: row.submitted_at,
        declaredName: parsed?.fullName ?? null,
        payloadAvailable: parsed !== null,
        firstSubmittedAt: row.first_submitted_at,
        dueAt: computeConferenceDueAt(row.first_submitted_at),
        isOverdue: isConferenceOverdue(row.first_submitted_at, nowMs),
        assignedToAccountUuid: row.assigned_to_account_uuid,
        assignmentRevision: row.assignment_revision,
        assignmentState: row.assignment_state,
        cycleId: row.cycle_id,
        conferenceStatus: row.conference_status,
        stateRevision: row.state_revision,
      };
    });

    const page: PastoralQueuePage = {
      page: pageRaw,
      pageSize: pageSizeRaw,
      total: totalRow?.total ?? 0,
      items,
    };
    return jsonReply(page);
  }

  async function handlePastoralAssignees(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();

    const url = new URL(request.url);
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "25");
    if (
      !Number.isSafeInteger(pageRaw) ||
      pageRaw < 1 ||
      pageRaw > 10000 ||
      !Number.isSafeInteger(pageSizeRaw) ||
      pageSizeRaw < 1 ||
      pageSizeRaw > 50
    ) {
      return errorReply(400, "22023", "Paginação inválida.");
    }

    const baseCte = `
      WITH eligible AS (
        SELECT
          p.id AS account_uuid,
          CASE WHEN length(trim(p.full_name)) > 0 THEN trim(p.full_name) ELSE NULL END AS display_name,
          GROUP_CONCAT(DISTINCT ur.role) AS roles_csv
        FROM users u
        JOIN profiles p ON p.id = u.id
        JOIN user_roles ur ON ur.user_id = u.id
        WHERE u.id <> ?
          AND u.active = 1
          AND u.email_verified_at IS NOT NULL
          AND p.active = 1
          AND ur.active = 1
          AND ur.scope_type IS NULL
          AND ur.scope_id IS NULL
          AND ur.role IN ('pastor', 'elder')
        GROUP BY p.id, p.full_name
      )`;

    const totalRow = await deps.db
      .prepare(`${baseCte} SELECT COUNT(*) AS total FROM eligible`)
      .bind(actor.userId)
      .first<{ total: number }>();

    const { results } = await deps.db
      .prepare(
        `${baseCte}
         SELECT account_uuid, display_name, roles_csv
         FROM eligible
         ORDER BY
           CASE WHEN display_name IS NULL THEN 1 ELSE 0 END ASC,
           lower(COALESCE(display_name, '')) ASC,
           account_uuid ASC
         LIMIT ? OFFSET ?`,
      )
      .bind(actor.userId, pageSizeRaw, (pageRaw - 1) * pageSizeRaw)
      .all<{ account_uuid: string; display_name: string | null; roles_csv: string }>();

    const items: PastoralAssignee[] = results.map((row) => ({
      accountUuid: row.account_uuid,
      displayName: row.display_name,
      roles: row.roles_csv
        .split(",")
        .filter((r): r is PastoralAssigneeRole => r === "pastor" || r === "elder")
        .sort(),
    }));

    const page: PastoralAssigneesPage = {
      page: pageRaw,
      pageSize: pageSizeRaw,
      total: totalRow?.total ?? 0,
      items,
    };
    return jsonReply(page);
  }

  async function handlePastoralDetail(request: Request, declarationId: string): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const nowMs = getNow().getTime();
    const actor = await resolveLiveActor(nowMs);
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();
    if (!isValidUuid(declarationId)) {
      return errorReply(400, "22023", "Identificador de declaração inválido.");
    }

    const assigneeEligibleSql = activeGlobalPastoralRoleSql("a.assigned_to_account_uuid");
    const row = await deps.db
      .prepare(
        `SELECT
           d.id AS declaration_id,
           d.first_submitted_at,
           c.id AS cycle_id,
           c.status AS cycle_status,
           c.state_revision,
           x.decided_at,
           x.result AS decision_result,
           v.id AS submission_id,
           v.submission_number,
           v.submitted_at,
           s.payload_json,
           a.assigned_to_account_uuid,
           COALESCE(a.revision, 0) AS assignment_revision,
           CASE
             WHEN a.declaration_id IS NULL THEN 'unassigned'
             WHEN ${assigneeEligibleSql} THEN 'assigned'
             ELSE 'needs_reassignment'
           END AS assignment_state
         FROM adult_declarations d
         JOIN adult_declaration_versions v
           ON v.declaration_id = d.id AND v.id = d.latest_submission_id
         JOIN adult_declaration_submission_payloads s
           ON s.submission_id = v.id
         JOIN adult_conference_cycles c
           ON c.declaration_id = d.id AND c.is_current = 1
         LEFT JOIN adult_conference_decisions x
           ON x.cycle_id = c.id
         LEFT JOIN adult_pastoral_assignments a
           ON a.declaration_id = d.id
         WHERE d.id = ?
           AND d.latest_submission_id IS NOT NULL
         LIMIT 1`,
      )
      .bind(declarationId)
      .first<{
        declaration_id: string;
        first_submitted_at: string;
        cycle_id: string;
        cycle_status: AdultConferenceStatus;
        state_revision: number;
        decided_at: string | null;
        decision_result: ClosedResult | null;
        submission_id: string;
        submission_number: number;
        submitted_at: string;
        payload_json: string;
        assigned_to_account_uuid: string | null;
        assignment_revision: number;
        assignment_state: AssignmentState;
      }>();

    if (!row) {
      return errorReply(404, "P0002", "Envio não encontrado ou indisponível para consulta.");
    }

    const parsed = parseStoredSubmissionPayload(row.payload_json);
    if (!parsed) {
      return errorReply(404, "P0002", "Conteúdo do envio indisponível para consulta.");
    }

    const closed =
      row.cycle_status === "fechado_como_membro" || row.cycle_status === "fechado_nao_efetivado";

    const detail: PastoralDetail = {
      declarationId: row.declaration_id,
      payloadAvailable: true,
      conference: {
        cycleId: row.cycle_id,
        status: row.cycle_status,
        stateRevision: row.state_revision,
        decidedAt: closed ? row.decided_at : null,
        result: closed ? row.decision_result : null,
      },
      firstSubmittedAt: row.first_submitted_at,
      dueAt: computeConferenceDueAt(row.first_submitted_at),
      isOverdue: isConferenceOverdue(row.first_submitted_at, nowMs),
      submission: {
        id: row.submission_id,
        submissionNumber: row.submission_number,
        submittedAt: row.submitted_at,
        fields: {
          fullName: parsed.fullName,
          birthDate: parsed.birthDate,
          sex: parsed.sex,
          cpf: parsed.cpf,
          mobile: parsed.mobile,
          noPhone: parsed.noPhone,
          fullAddress: parsed.fullAddress,
          maritalStatus: parsed.maritalStatus,
          childrenCount: parsed.childrenCount,
        },
      },
      assignment: {
        state: row.assignment_state,
        revision: row.assignment_revision,
        assignedToAccountUuid: row.assigned_to_account_uuid,
      },
    };

    return jsonReply(detail);
  }

  async function handlePastoralAssign(request: Request, declarationId: string): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const nowMs = getNow().getTime();
    const actor = await resolveLiveActor(nowMs);
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();
    if (!isValidUuid(declarationId)) {
      return errorReply(400, "22023", "Identificador de declaração inválido.");
    }

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return errorReply(parsedBody.status, "22023", "Atribuição inválida.");
    const body = asObject(parsedBody.value);
    if (!body) return errorReply(400, "22023", "Atribuição inválida.");

    const expectedRevision = body.expectedRevision;
    const assigneeAccountIdRaw = body.assigneeAccountId;
    if (
      typeof expectedRevision !== "number" ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 0 ||
      (assigneeAccountIdRaw !== null &&
        assigneeAccountIdRaw !== undefined &&
        !isValidUuid(assigneeAccountIdRaw))
    ) {
      return errorReply(400, "22023", "Parâmetros de atribuição inválidos.");
    }

    const targetId =
      typeof assigneeAccountIdRaw === "string" ? assigneeAccountIdRaw.trim() : actor.userId;

    const current = await deps.db
      .prepare(
        `SELECT
           d.id,
           d.latest_submission_id,
           c.status AS cycle_status,
           a.assigned_to_account_uuid,
           COALESCE(a.revision, 0) AS revision
         FROM adult_declarations d
         LEFT JOIN adult_conference_cycles c
           ON c.declaration_id = d.id AND c.is_current = 1
         LEFT JOIN adult_pastoral_assignments a
           ON a.declaration_id = d.id
         WHERE d.id = ?
           AND d.latest_submission_id IS NOT NULL
         LIMIT 1`,
      )
      .bind(declarationId)
      .first<{
        id: string;
        latest_submission_id: string;
        cycle_status: AdultConferenceStatus | null;
        assigned_to_account_uuid: string | null;
        revision: number;
      }>();

    if (!current) {
      return errorReply(404, "P0002", "Envio não encontrado.");
    }

    const targetEligible = await deps.db
      .prepare(`SELECT CASE WHEN ${activeGlobalPastoralRoleSql("?")} THEN 1 ELSE 0 END AS ok`)
      .bind(targetId)
      .first<{ ok: number }>();
    if (!targetEligible?.ok) {
      return errorReply(403, "42501", "Destinatário pastoral indisponível.");
    }

    if (
      !current.cycle_status ||
      !VALID_PENDING_STATUSES.has(current.cycle_status as PendingConferenceStatus)
    ) {
      return errorReply(409, "40001", "Conferência encerrada ou ciclo indisponível.");
    }

    if (current.revision > 0 && current.assigned_to_account_uuid === targetId) {
      if (expectedRevision === current.revision || expectedRevision === current.revision - 1) {
        const result: PastoralAssignmentResult = {
          declarationId,
          assignedToAccountUuid: targetId,
          assignmentRevision: current.revision,
          changed: false,
        };
        return jsonReply(result);
      }
    }

    if (current.revision !== expectedRevision) {
      return errorReply(
        409,
        "40001",
        "A atribuição mudou. Confira os dados atualizados antes de tentar novamente.",
      );
    }

    await deps.beforeCommit?.("assignPastoral");

    const commitNow = getNow();
    const commitNowIso = commitNow.toISOString();
    const commitNowMs = commitNow.getTime();
    const nextRevision = expectedRevision + 1;

    const statements: D1PreparedStatement[] = [
      assertLiveSessionStmt(actor, commitNowMs),
      assertPastoralReviewerStmt(actor.userId),
      assertPastoralReviewerStmt(targetId),
      deps.db
        .prepare(
          `INSERT INTO adult_recadastro_tx_guards (ok, code)
           SELECT CASE WHEN EXISTS (
             SELECT 1
             FROM adult_declarations d
             JOIN adult_conference_cycles c
               ON c.declaration_id = d.id AND c.is_current = 1
               AND c.status IN ('aguardando_conferencia', 'duvida_pendente', 'ajuste_solicitado')
             LEFT JOIN adult_pastoral_assignments a ON a.declaration_id = d.id
             WHERE d.id = ?
               AND d.latest_submission_id IS NOT NULL
               AND COALESCE(a.revision, 0) = ?
           ) THEN 1 ELSE 0 END, 'CONFLICT'`,
        )
        .bind(declarationId, expectedRevision),
    ];

    if (expectedRevision === 0) {
      statements.push(
        deps.db
          .prepare(
            `INSERT INTO adult_pastoral_assignments (
               declaration_id, assigned_to_account_uuid, assigned_by_account_uuid, assigned_at, revision
             ) VALUES (?, ?, ?, ?, 1)`,
          )
          .bind(declarationId, targetId, actor.userId, commitNowIso),
      );
    } else {
      statements.push(
        deps.db
          .prepare(
            `UPDATE adult_pastoral_assignments
             SET assigned_to_account_uuid = ?,
                 assigned_by_account_uuid = ?,
                 assigned_at = ?,
                 revision = ?
             WHERE declaration_id = ? AND revision = ?`,
          )
          .bind(
            targetId,
            actor.userId,
            commitNowIso,
            nextRevision,
            declarationId,
            expectedRevision,
          ),
      );
    }

    statements.push(
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           VALUES (?, 'recadastro.pastoral_assigned', 'adult_declaration', ?, ?)`,
        )
        .bind(
          actor.userId,
          declarationId,
          JSON.stringify({
            actor_account_uuid: actor.userId,
            assignee_account_uuid: targetId,
            assignment_revision: nextRevision,
          }),
        ),
    );

    try {
      await deps.db.batch(statements);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_UNAUTHORIZED")) return pastoralDeniedReply();
      if (msg.includes("ERR_CONFLICT") || /UNIQUE constraint failed/i.test(msg)) {
        return errorReply(
          409,
          "40001",
          "A atribuição mudou. Confira os dados atualizados antes de tentar novamente.",
        );
      }
      throw error;
    }

    const result: PastoralAssignmentResult = {
      declarationId,
      assignedToAccountUuid: targetId,
      assignmentRevision: nextRevision,
      changed: true,
    };
    return jsonReply(result);
  }

  async function handlePastoralPending(request: Request, declarationId: string): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();
    if (!isValidUuid(declarationId)) {
      return errorReply(400, "22023", "Identificador de declaração inválido.");
    }

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return errorReply(parsedBody.status, "22023", "Estado inválido.");
    const body = asObject(parsedBody.value);
    if (!body) return errorReply(400, "22023", "Estado inválido.");

    const cycleId = body.cycleId;
    const submissionId = body.submissionId;
    const expectedStateRevision = body.expectedStateRevision;
    const expectedAssignmentRevision = body.expectedAssignmentRevision;
    const status = body.status;

    if (
      !isValidUuid(cycleId) ||
      !isValidUuid(submissionId) ||
      typeof expectedStateRevision !== "number" ||
      !Number.isSafeInteger(expectedStateRevision) ||
      expectedStateRevision < 1 ||
      typeof expectedAssignmentRevision !== "number" ||
      !Number.isSafeInteger(expectedAssignmentRevision) ||
      expectedAssignmentRevision < 1 ||
      typeof status !== "string" ||
      !VALID_PENDING_STATUSES.has(status as PendingConferenceStatus)
    ) {
      return errorReply(400, "22023", "Parâmetros de andamento inválidos.");
    }

    const current = await deps.db
      .prepare(
        `SELECT
           d.latest_submission_id,
           c.id AS cycle_id,
           c.status AS cycle_status,
           c.state_revision,
           a.assigned_to_account_uuid,
           a.revision AS assignment_revision
         FROM adult_declarations d
         LEFT JOIN adult_conference_cycles c ON c.declaration_id = d.id AND c.is_current = 1
         LEFT JOIN adult_pastoral_assignments a ON a.declaration_id = d.id
         WHERE d.id = ?
         LIMIT 1`,
      )
      .bind(declarationId)
      .first<{
        latest_submission_id: string | null;
        cycle_id: string | null;
        cycle_status: AdultConferenceStatus | null;
        state_revision: number | null;
        assigned_to_account_uuid: string | null;
        assignment_revision: number | null;
      }>();

    if (!current) return errorReply(404, "P0002", "Envio indisponível.");
    if (current.assigned_to_account_uuid !== actor.userId) {
      return errorReply(
        403,
        "42501",
        "Somente o responsável pastoral atual pode alterar o andamento.",
      );
    }
    if (
      current.cycle_id !== cycleId ||
      current.latest_submission_id !== submissionId ||
      current.state_revision !== expectedStateRevision ||
      current.assignment_revision !== expectedAssignmentRevision ||
      !current.cycle_status ||
      !VALID_PENDING_STATUSES.has(current.cycle_status as PendingConferenceStatus)
    ) {
      return errorReply(
        409,
        "40001",
        "A conferência mudou. Atualize a consulta e confirme novamente.",
      );
    }

    if (current.cycle_status === status) {
      const result: PendingConferenceResult = {
        cycleId,
        status: status as PendingConferenceStatus,
        stateRevision: current.state_revision,
        changed: false,
      };
      return jsonReply(result);
    }

    await deps.beforeCommit?.("setPendingStatus");
    const commitNowMs = getNow().getTime();

    try {
      await deps.db.batch([
        assertLiveSessionStmt(actor, commitNowMs),
        assertPastoralReviewerStmt(actor.userId),
        deps.db
          .prepare(
            `INSERT INTO adult_recadastro_tx_guards (ok, code)
             SELECT CASE WHEN EXISTS (
               SELECT 1
               FROM adult_pastoral_assignments a
               WHERE a.declaration_id = ?
                 AND a.assigned_to_account_uuid = ?
             ) THEN 1 ELSE 0 END, 'AUTHZ'`,
          )
          .bind(declarationId, actor.userId),
        deps.db
          .prepare(
            `INSERT INTO adult_recadastro_tx_guards (ok, code)
             SELECT CASE WHEN EXISTS (
               SELECT 1
               FROM adult_declarations d
               JOIN adult_conference_cycles c ON c.declaration_id = d.id AND c.is_current = 1
               JOIN adult_pastoral_assignments a ON a.declaration_id = d.id
               WHERE d.id = ?
                 AND d.latest_submission_id = ?
                 AND c.id = ?
                 AND c.status IN ('aguardando_conferencia', 'duvida_pendente', 'ajuste_solicitado')
                 AND c.state_revision = ?
                 AND a.assigned_to_account_uuid = ?
                 AND a.revision = ?
             ) THEN 1 ELSE 0 END, 'CONFLICT'`,
          )
          .bind(
            declarationId,
            submissionId,
            cycleId,
            expectedStateRevision,
            actor.userId,
            expectedAssignmentRevision,
          ),
        deps.db
          .prepare(
            `UPDATE adult_conference_cycles
             SET status = ?, state_revision = state_revision + 1
             WHERE id = ? AND state_revision = ?`,
          )
          .bind(status, cycleId, expectedStateRevision),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             VALUES (?, 'recadastro.conference_pending', 'adult_declaration', ?, ?)`,
          )
          .bind(actor.userId, declarationId, JSON.stringify({ cycle_id: cycleId, status })),
      ]);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_UNAUTHORIZED")) return pastoralDeniedReply();
      if (msg.includes("ERR_CONFLICT")) {
        return errorReply(
          409,
          "40001",
          "A conferência mudou. Atualize a consulta e confirme novamente.",
        );
      }
      throw error;
    }

    const result: PendingConferenceResult = {
      cycleId,
      status: status as PendingConferenceStatus,
      stateRevision: expectedStateRevision + 1,
      changed: true,
    };
    return jsonReply(result);
  }

  async function handlePersons(request: Request): Promise<Response> {
    if (request.method === "GET") return handleSearchPersons(request);
    if (request.method === "POST") return handleCreatePerson(request);
    return methodNotAllowed(["GET", "POST"]);
  }

  async function handleSearchPersons(request: Request): Promise<Response> {
    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();

    const url = new URL(request.url);
    const search = (url.searchParams.get("search") ?? "").trim();
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "25");

    if (
      search.length > 100 ||
      !Number.isSafeInteger(pageRaw) ||
      pageRaw < 1 ||
      pageRaw > 10000 ||
      !Number.isSafeInteger(pageSizeRaw) ||
      pageSizeRaw < 1 ||
      pageSizeRaw > 50
    ) {
      return errorReply(400, "22023", "Consulta ou paginação inválida.");
    }

    const pattern = search ? `%${escapeLikePattern(search)}%` : null;
    const whereSql = pattern ? "WHERE lower(p.full_name) LIKE lower(?) ESCAPE '\\'" : "";

    const totalRow = await deps.db
      .prepare(`SELECT COUNT(*) AS total FROM persons p ${whereSql}`)
      .bind(...(pattern ? [pattern] : []))
      .first<{ total: number }>();

    const { results } = await deps.db
      .prepare(
        `SELECT
           p.id AS person_id,
           p.full_name,
           p.birth_date,
           COALESCE(m.status, 'a_conferir') AS membership_status,
           COALESCE(c.official_status, 'a_conferir') AS communicant_status,
           EXISTS (
             SELECT 1
             FROM person_account_links l
             WHERE l.person_id = p.id
               AND l.status = 'confirmed'
               AND l.account_id IS NOT NULL
           ) AS has_confirmed_account
         FROM persons p
         LEFT JOIN person_membership m ON m.person_id = p.id
         LEFT JOIN person_communicant_status c ON c.person_id = p.id
         ${whereSql}
         ORDER BY lower(p.full_name) ASC, p.id ASC
         LIMIT ? OFFSET ?`,
      )
      .bind(...(pattern ? [pattern] : []), pageSizeRaw, (pageRaw - 1) * pageSizeRaw)
      .all<{
        person_id: string;
        full_name: string;
        birth_date: string | null;
        membership_status: MembershipStatus;
        communicant_status: CommunicantStatus;
        has_confirmed_account: number;
      }>();

    const items: RolPersonItem[] = results.map((row) => ({
      personId: row.person_id,
      fullName: row.full_name,
      birthDate: row.birth_date,
      membershipStatus: row.membership_status,
      communicantStatus: row.communicant_status,
      hasConfirmedAccount: Boolean(row.has_confirmed_account),
    }));

    const page: RolPersonSearchPage = {
      page: pageRaw,
      pageSize: pageSizeRaw,
      total: totalRow?.total ?? 0,
      items,
    };
    return jsonReply(page);
  }

  /**
   * Criação institucional explícita em passo separado (0005 / 0014).
   * Sempre nasce como 'a_conferir', sem vínculo de conta nem membresia automática.
   */
  async function handleCreatePerson(request: Request): Promise<Response> {
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const now = getNow();
    const actor = await resolveLiveActor(now.getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return errorReply(parsedBody.status, "22023", "Dados de Pessoa inválidos.");
    const body = asObject(parsedBody.value);
    if (!body) return errorReply(400, "22023", "Dados de Pessoa inválidos.");

    const operationId = body.operationId;
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const birthDateRaw =
      body.birthDate === null || body.birthDate === undefined
        ? null
        : typeof body.birthDate === "string"
          ? body.birthDate.trim() || null
          : "INVALID";

    if (
      !isValidUuid(operationId) ||
      fullName.length < 1 ||
      fullName.length > 255 ||
      birthDateRaw === "INVALID" ||
      (birthDateRaw !== null && !isNotFutureDate(birthDateRaw, now))
    ) {
      return errorReply(400, "22023", "Dados de Pessoa inválidos.");
    }

    const requestHash = await sha256HexText(JSON.stringify([operationId, fullName, birthDateRaw]));
    const creatorId = actor.userId;
    async function readReceipt(receiptId: string): Promise<Response | null> {
      const receipt = await deps.db
        .prepare(
          "SELECT person_id, request_hash FROM person_institutional_create_operations WHERE operation_id = ? AND actor_id = ?",
        )
        .bind(receiptId, creatorId)
        .first<{ person_id: string; request_hash: string }>();
      if (!receipt) return null;
      if (receipt.request_hash !== requestHash)
        return errorReply(
          409,
          "40001",
          "Os dados desta operação mudaram. Confira a Pessoa antes de continuar.",
        );
      return jsonReply({
        operationId: receiptId,
        personId: receipt.person_id,
        replayed: true,
      } satisfies CreatePersonResult);
    }
    const receipt = await readReceipt(operationId);
    if (receipt) return receipt;

    await deps.beforeCommit?.("createPerson");

    const commitNow = getNow();
    const commitNowIso = commitNow.toISOString();
    const commitNowMs = commitNow.getTime();
    const personId = crypto.randomUUID();

    try {
      await deps.db.batch([
        assertLiveSessionStmt(actor, commitNowMs),
        assertPastoralReviewerStmt(actor.userId),
        deps.db
          .prepare(
            `INSERT INTO persons (id, full_name, birth_date, institutional_revision, created_by, created_at, updated_at)
             VALUES (?, ?, ?, 0, ?, ?, ?)`,
          )
          .bind(personId, fullName, birthDateRaw, actor.userId, commitNowIso, commitNowIso),
        deps.db
          .prepare(`INSERT INTO person_membership (person_id, status) VALUES (?, 'a_conferir')`)
          .bind(personId),
        deps.db
          .prepare(
            `INSERT INTO person_communicant_status (person_id, official_status) VALUES (?, 'a_conferir')`,
          )
          .bind(personId),
        deps.db
          .prepare(
            `INSERT INTO person_institutional_create_operations (operation_id, actor_id, person_id, created_at, request_hash)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(operationId, actor.userId, personId, commitNowIso, requestHash),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             VALUES (?, 'person.created', 'person', ?, '{}')`,
          )
          .bind(actor.userId, personId),
      ]);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_UNAUTHORIZED")) return pastoralDeniedReply();
      if (/UNIQUE constraint failed: person_institutional_create_operations/i.test(msg)) {
        const committed = await readReceipt(operationId);
        if (committed) return committed;
        return errorReply(409, "40001", "Operação indisponível.");
      }
      throw error;
    }

    const result: CreatePersonResult = {
      operationId,
      personId,
      replayed: false,
    };
    return jsonReply(result, 201);
  }

  /**
   * Ato institucional explícito de situação no rol (separado do envio/vínculo).
   */
  async function handleUpdatePersonMembership(
    request: Request,
    personId: string,
  ): Promise<Response> {
    if (request.method !== "PATCH") return methodNotAllowed(["PATCH"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();
    if (!isValidUuid(personId)) {
      return errorReply(400, "22023", "Identificador de Pessoa inválido.");
    }

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return errorReply(parsedBody.status, "22023", "Situação inválida.");
    const body = asObject(parsedBody.value);
    const status = body?.membershipStatus;
    const expectedRevision = body?.expectedRevision;
    if (
      typeof expectedRevision !== "number" ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 0
    ) {
      return errorReply(400, "22023", "Examine a ficha antes de alterar a situação.");
    }
    if (typeof status !== "string" || !VALID_MEMBERSHIP_STATUSES.has(status as MembershipStatus)) {
      return errorReply(400, "22023", "Situação institucional inválida.");
    }

    const person = await deps.db
      .prepare(`SELECT id FROM persons WHERE id = ?`)
      .bind(personId)
      .first<{ id: string }>();
    if (!person) return errorReply(404, "P0002", "Pessoa não encontrada.");

    const commitNow = getNow();
    const commitNowIso = commitNow.toISOString();
    const commitNowMs = commitNow.getTime();

    try {
      await deps.db.batch([
        assertLiveSessionStmt(actor, commitNowMs),
        assertPastoralReviewerStmt(actor.userId),
        deps.db
          .prepare(
            `INSERT INTO adult_recadastro_tx_guards(ok, code)
          SELECT EXISTS (SELECT 1 FROM persons p JOIN person_membership m ON m.person_id = p.id
          WHERE p.id = ? AND p.institutional_revision = ? AND m.status <> ?), 'CONFLICT'`,
          )
          .bind(personId, expectedRevision, status),
        deps.db
          .prepare(
            `UPDATE person_membership
             SET status = ?,
                 confirmed_by = CASE WHEN ? = 'a_conferir' THEN NULL ELSE ? END,
                 confirmed_at = CASE WHEN ? = 'a_conferir' THEN NULL ELSE ? END
             WHERE person_id = ?`,
          )
          .bind(status, status, actor.userId, status, commitNowIso, personId),
        deps.db
          .prepare(
            `UPDATE persons
             SET institutional_revision = institutional_revision + 1, updated_at = ?
             WHERE id = ?`,
          )
          .bind(commitNowIso, personId),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             VALUES (?, 'person_membership.updated', 'person', ?, ?)`,
          )
          .bind(actor.userId, personId, JSON.stringify({ membership_status: status })),
      ]);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_UNAUTHORIZED")) return pastoralDeniedReply();
      if (msg.includes("ERR_CONFLICT"))
        return errorReply(
          409,
          "40001",
          "A ficha mudou. Examine a situação atual antes de continuar.",
        );
      throw error;
    }

    return jsonReply({ personId, membershipStatus: status });
  }

  async function readExaminedCandidate(params: {
    actorId: string;
    declarationId: string;
    cycleId: string;
    submissionId: string;
    stateRevision: number;
    assignmentRevision: number;
    personId: string;
  }) {
    const row = await deps.db
      .prepare(
        `SELECT
           p.id AS person_id,
           p.full_name,
           p.birth_date,
           p.institutional_revision,
           m.person_id AS membership_present,
           m.status AS membership_status,
           t.person_id AS details_present,
           t.sex,
           t.cpf,
           t.mobile,
           t.no_phone,
           t.full_address,
           t.marital_status,
           t.children_count,
           d.account_id AS declaration_account_id,
           lp.account_id AS chosen_account_id,
           la.person_id AS account_person_id
         FROM adult_declarations d
         JOIN adult_conference_cycles c
           ON c.declaration_id = d.id
           AND c.is_current = 1
           AND c.id = ?
           AND c.status IN ('aguardando_conferencia', 'duvida_pendente', 'ajuste_solicitado')
           AND c.state_revision = ?
         JOIN adult_pastoral_assignments a
           ON a.declaration_id = d.id
           AND a.assigned_to_account_uuid = ?
           AND a.revision = ?
         JOIN persons p ON p.id = ?
         JOIN person_membership m ON m.person_id = p.id
         LEFT JOIN person_adult_details t ON t.person_id = p.id
         LEFT JOIN person_account_links lp
           ON lp.person_id = p.id AND lp.status = 'confirmed' AND lp.account_id IS NOT NULL
         LEFT JOIN person_account_links la
           ON la.account_id = d.account_id AND la.status = 'confirmed' AND la.account_id IS NOT NULL
         WHERE d.id = ?
           AND d.latest_submission_id = ?
           AND ${activeGlobalPastoralRoleSql("?")}
         LIMIT 1`,
      )
      .bind(
        params.cycleId,
        params.stateRevision,
        params.actorId,
        params.assignmentRevision,
        params.personId,
        params.declarationId,
        params.submissionId,
        params.actorId,
      )
      .first<{
        person_id: string;
        full_name: string;
        birth_date: string | null;
        institutional_revision: number;
        membership_present: string | null;
        membership_status: MembershipStatus;
        details_present: string | null;
        sex: string | null;
        cpf: string | null;
        mobile: string | null;
        no_phone: number | null;
        full_address: string | null;
        marital_status: string | null;
        children_count: number | null;
        declaration_account_id: string | null;
        chosen_account_id: string | null;
        account_person_id: string | null;
      }>();

    if (!row) return null;

    const noPhone = row.no_phone === null ? null : Boolean(row.no_phone);
    const material = buildSnapshotMaterial({
      actorId: params.actorId,
      declarationId: params.declarationId,
      cycleId: params.cycleId,
      submissionId: params.submissionId,
      personId: row.person_id,
      stateRevision: params.stateRevision,
      assignmentRevision: params.assignmentRevision,
      fullName: row.full_name,
      birthDate: row.birth_date,
      membershipPresent: row.membership_present !== null,
      membershipStatus: row.membership_status,
      detailsPresent: row.details_present !== null,
      sex: row.sex,
      cpf: row.cpf,
      mobile: row.mobile,
      noPhone,
      fullAddress: row.full_address,
      maritalStatus: row.marital_status,
      childrenCount: row.children_count,
      chosenAccountId: row.chosen_account_id,
      declarationAccountId: row.declaration_account_id,
      accountPersonId: row.account_person_id,
    });

    return {
      row,
      material,
      candidate: {
        fullName: row.full_name,
        birthDate: row.birth_date,
        membershipStatus: row.membership_status,
        hasConfirmedAccount: row.chosen_account_id !== null,
        institutionalRevision: row.institutional_revision,
        details: {
          sex: row.sex,
          cpf: row.cpf,
          mobile: row.mobile,
          noPhone,
          fullAddress: row.full_address,
          maritalStatus: row.marital_status,
          childrenCount: row.children_count,
        },
      },
    };
  }

  async function handleCandidateSnapshot(
    request: Request,
    declarationId: string,
  ): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();
    if (!isValidUuid(declarationId)) {
      return errorReply(400, "22023", "Contexto inválido.");
    }

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return errorReply(parsedBody.status, "22023", "Contexto inválido.");
    const body = asObject(parsedBody.value);
    if (!body) return errorReply(400, "22023", "Contexto inválido.");

    const cycleId = body.cycleId;
    const submissionId = body.submissionId;
    const expectedStateRevision = body.expectedStateRevision;
    const expectedAssignmentRevision = body.expectedAssignmentRevision;
    const personId = body.personId;

    if (
      !isValidUuid(cycleId) ||
      !isValidUuid(submissionId) ||
      !isValidUuid(personId) ||
      typeof expectedStateRevision !== "number" ||
      !Number.isSafeInteger(expectedStateRevision) ||
      expectedStateRevision < 1 ||
      typeof expectedAssignmentRevision !== "number" ||
      !Number.isSafeInteger(expectedAssignmentRevision) ||
      expectedAssignmentRevision < 1
    ) {
      return errorReply(400, "22023", "Contexto inválido.");
    }

    const assignedRow = await deps.db
      .prepare(
        `SELECT assigned_to_account_uuid
         FROM adult_pastoral_assignments
         WHERE declaration_id = ?`,
      )
      .bind(declarationId)
      .first<{ assigned_to_account_uuid: string }>();

    if (!assignedRow || assignedRow.assigned_to_account_uuid !== actor.userId) {
      return errorReply(403, "42501", "Responsável pastoral indisponível.");
    }

    const examined = await readExaminedCandidate({
      actorId: actor.userId,
      declarationId,
      cycleId,
      submissionId,
      stateRevision: expectedStateRevision,
      assignmentRevision: expectedAssignmentRevision,
      personId,
    });

    if (!examined) {
      const personExists = await deps.db
        .prepare(`SELECT 1 AS ok FROM persons WHERE id = ?`)
        .bind(personId)
        .first<{ ok: number }>();
      if (!personExists) return errorReply(404, "P0002", "Pessoa indisponível.");
      return errorReply(
        409,
        "40001",
        "A conferência mudou. Atualize a consulta e examine novamente.",
      );
    }

    await deps.beforeCommit?.("issueSnapshot");

    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    const tokenText = toBase64Url(tokenBytes);
    const tokenHash = await sha256HexBytes(tokenBytes);
    const snapshotMac = await hmacSha256Hex(tokenBytes, examined.material);

    const commitNow = getNow();
    const issuedAtIso = commitNow.toISOString();
    const expiresAtMs = commitNow.getTime() + SNAPSHOT_TTL_MS;
    const expiresAtIso = new Date(expiresAtMs).toISOString();

    try {
      await deps.db.batch([
        assertLiveSessionStmt(actor, commitNow.getTime()),
        assertPastoralReviewerStmt(actor.userId),
        deps.db
          .prepare(
            `INSERT INTO adult_recadastro_tx_guards (ok, code)
             SELECT CASE WHEN EXISTS (
               SELECT 1
               FROM adult_declarations d
               JOIN adult_conference_cycles c
                 ON c.declaration_id = d.id AND c.is_current = 1 AND c.id = ?
                 AND c.status IN ('aguardando_conferencia', 'duvida_pendente', 'ajuste_solicitado')
                 AND c.state_revision = ?
               JOIN adult_pastoral_assignments a
                 ON a.declaration_id = d.id AND a.assigned_to_account_uuid = ?
                 AND a.revision = ?
               JOIN persons p ON p.id = ?
               WHERE d.id = ? AND d.latest_submission_id = ?
                 AND p.institutional_revision = ?
             ) THEN 1 ELSE 0 END, 'CONFLICT'`,
          )
          .bind(
            cycleId,
            expectedStateRevision,
            actor.userId,
            expectedAssignmentRevision,
            personId,
            declarationId,
            submissionId,
            examined.row.institutional_revision,
          ),
        deps.db
          .prepare(`DELETE FROM adult_conference_examined_tokens WHERE expires_at_ms <= ?`)
          .bind(commitNow.getTime()),
        deps.db
          .prepare(
            `INSERT INTO adult_conference_examined_tokens (
               token_hash, snapshot_mac, actor_id, declaration_id, cycle_id, submission_id,
               state_revision, assignment_revision, person_id, institutional_revision,
               membership_status, chosen_account_id, account_person_id,
               issued_at, expires_at, expires_at_ms
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            tokenHash,
            snapshotMac,
            actor.userId,
            declarationId,
            cycleId,
            submissionId,
            expectedStateRevision,
            expectedAssignmentRevision,
            personId,
            examined.row.institutional_revision,
            examined.row.membership_status,
            examined.row.chosen_account_id,
            examined.row.account_person_id,
            issuedAtIso,
            expiresAtIso,
            expiresAtMs,
          ),
      ]);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_UNAUTHORIZED")) return pastoralDeniedReply();
      if (msg.includes("ERR_CONFLICT")) {
        return errorReply(
          409,
          "40001",
          "A conferência mudou. Atualize a consulta e examine novamente.",
        );
      }
      throw error;
    }

    const responsePayload: CandidateSnapshot = {
      declarationId,
      cycleId,
      submissionId,
      stateRevision: expectedStateRevision,
      assignmentRevision: expectedAssignmentRevision,
      personId,
      candidate: examined.candidate,
      examinedToken: tokenText,
      expiresAt: expiresAtIso,
    };
    return jsonReply(responsePayload);
  }

  async function readDecisionReceipt(decisionId: string): Promise<{
    cpfWithdrawalPending: boolean;
    notice: "manual_required" | "email_pending" | "not_required";
  }> {
    const cpfRow = await deps.db
      .prepare(
        `SELECT 1 AS ok
         FROM adult_conference_cpf_withdrawal_intents
         WHERE decision_id = ? AND state = 'pending'
         LIMIT 1`,
      )
      .bind(decisionId)
      .first<{ ok: number }>();

    const noticeRow = await deps.db
      .prepare(
        `SELECT email_state, manual_state
         FROM adult_conference_notice_intents
         WHERE decision_id = ?
         LIMIT 1`,
      )
      .bind(decisionId)
      .first<{ email_state: string; manual_state: string }>();

    const notice: "manual_required" | "email_pending" | "not_required" =
      noticeRow?.manual_state === "required"
        ? "manual_required"
        : noticeRow?.email_state === "pending"
          ? "email_pending"
          : "not_required";

    return {
      cpfWithdrawalPending: Boolean(cpfRow),
      notice,
    };
  }

  async function handleConcludeConference(
    request: Request,
    declarationId: string,
  ): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const now = getNow();
    const actor = await resolveLiveActor(now.getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();
    if (!isValidUuid(declarationId)) {
      return errorReply(400, "22023", "Decisão inválida.");
    }

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return errorReply(parsedBody.status, "22023", "Decisão inválida.");
    const body = asObject(parsedBody.value);
    if (!body) return errorReply(400, "22023", "Decisão inválida.");

    const cycleId = body.cycleId;
    const submissionId = body.submissionId;
    const expectedStateRevision = body.expectedStateRevision;
    const expectedAssignmentRevision = body.expectedAssignmentRevision;
    const personId = body.personId;
    const result = body.result;
    const identityMethod = body.identityMethod;
    const linkAccount = body.linkAccount;
    const examinedToken = body.examinedToken;
    const exceptionsObj = asObject(body.exceptions ?? {});

    if (
      !isValidUuid(cycleId) ||
      !isValidUuid(submissionId) ||
      !isValidUuid(personId) ||
      typeof expectedStateRevision !== "number" ||
      !Number.isSafeInteger(expectedStateRevision) ||
      expectedStateRevision < 1 ||
      typeof expectedAssignmentRevision !== "number" ||
      !Number.isSafeInteger(expectedAssignmentRevision) ||
      expectedAssignmentRevision < 1 ||
      typeof linkAccount !== "boolean" ||
      typeof result !== "string" ||
      !VALID_CLOSED_RESULTS.has(result as ClosedResult) ||
      typeof identityMethod !== "string" ||
      !VALID_IDENTITY_METHODS.has(identityMethod as IdentityMethod) ||
      typeof examinedToken !== "string" ||
      !exceptionsObj
    ) {
      return errorReply(400, "22023", "Decisão inválida.");
    }

    const normalizedExceptions: Partial<Record<DecisionField, string>> = {};
    for (const [key, rawValue] of Object.entries(exceptionsObj)) {
      if (!(DECISION_FIELDS as readonly string[]).includes(key)) {
        return errorReply(400, "22023", "Campo de exceção inválido.");
      }
      if (typeof rawValue !== "string") {
        return errorReply(400, "22023", "Motivo de exceção inválido.");
      }
      const trimmed = rawValue.trim();
      if (trimmed.length < 1 || trimmed.length > 500) {
        return errorReply(400, "22023", "Motivo de exceção deve ter entre 1 e 500 caracteres.");
      }
      normalizedExceptions[key as DecisionField] = trimmed;
    }

    const tokenBytes = fromBase64Url32(examinedToken);
    if (!tokenBytes) {
      return errorReply(400, "22023", "Token de ficha examinada inválido.");
    }
    const tokenHash = await sha256HexBytes(tokenBytes);

    const sortedExceptions: Record<string, string> = {};
    for (const key of DECISION_FIELDS) {
      if (normalizedExceptions[key] !== undefined) {
        sortedExceptions[key] = normalizedExceptions[key]!;
      }
    }

    const commandDigest = await sha256HexText(
      JSON.stringify({
        contract_version: 2,
        examined_token_hash: tokenHash,
        actor: actor.userId,
        declaration: declarationId,
        cycle: cycleId,
        submission: submissionId,
        state_revision: expectedStateRevision,
        assignment_revision: expectedAssignmentRevision,
        person: personId,
        result,
        identity_method: identityMethod,
        exceptions: sortedExceptions,
        link_account: linkAccount,
      }),
    );

    // 1) Carrega declaração, ciclo atual e atribuição.
    const stateRow = await deps.db
      .prepare(
        `SELECT
           d.id AS declaration_id,
           d.account_id AS declaration_account_id,
           d.latest_submission_id,
           c.id AS cycle_id,
           c.status AS cycle_status,
           c.state_revision AS cycle_state_revision,
           a.assigned_to_account_uuid,
           a.revision AS assignment_revision
         FROM adult_declarations d
         LEFT JOIN adult_conference_cycles c ON c.declaration_id = d.id AND c.is_current = 1
         LEFT JOIN adult_pastoral_assignments a ON a.declaration_id = d.id
         WHERE d.id = ?
         LIMIT 1`,
      )
      .bind(declarationId)
      .first<{
        declaration_id: string;
        declaration_account_id: string | null;
        latest_submission_id: string | null;
        cycle_id: string | null;
        cycle_status: AdultConferenceStatus | null;
        cycle_state_revision: number | null;
        assigned_to_account_uuid: string | null;
        assignment_revision: number | null;
      }>();

    if (!stateRow) {
      return errorReply(404, "P0002", "Envio indisponível.");
    }

    // Revogação/não-atribuição tem precedência sobre retry ou conflito (42501).
    if (stateRow.assigned_to_account_uuid !== actor.userId) {
      return errorReply(403, "42501", "Responsável pastoral indisponível.");
    }

    if (
      stateRow.cycle_id !== cycleId ||
      stateRow.assignment_revision !== expectedAssignmentRevision ||
      stateRow.latest_submission_id !== submissionId
    ) {
      return errorReply(
        409,
        "40001",
        "A conferência mudou (nova versão enviada ou atribuição alterada). Atualize a consulta.",
      );
    }

    // 2) Retry idempotente exato de ciclo já fechado.
    if (
      stateRow.cycle_status === "fechado_como_membro" ||
      stateRow.cycle_status === "fechado_nao_efetivado"
    ) {
      const existingDecision = await deps.db
        .prepare(
          `SELECT id, command_digest, decided_by_account_uuid, decided_from_state_revision, examined_contract_version
           FROM adult_conference_decisions
           WHERE cycle_id = ?
           LIMIT 1`,
        )
        .bind(cycleId)
        .first<{
          id: string;
          command_digest: string;
          decided_by_account_uuid: string;
          decided_from_state_revision: number;
          examined_contract_version: number;
        }>();

      if (
        existingDecision &&
        existingDecision.examined_contract_version === 2 &&
        existingDecision.command_digest === commandDigest &&
        existingDecision.decided_by_account_uuid === actor.userId &&
        existingDecision.decided_from_state_revision === expectedStateRevision
      ) {
        const receipt = await readDecisionReceipt(existingDecision.id);
        const replayResult: DecisionResult = {
          declarationId,
          cycleId,
          stateRevision: stateRow.cycle_state_revision!,
          status: stateRow.cycle_status,
          decisionId: existingDecision.id,
          changed: false,
          cpfWithdrawalPending: receipt.cpfWithdrawalPending,
          notice: receipt.notice,
        };
        return jsonReply(replayResult);
      }

      return errorReply(409, "40001", "Ciclo já decidido.");
    }

    if (
      !stateRow.cycle_status ||
      !VALID_PENDING_STATUSES.has(stateRow.cycle_status as PendingConferenceStatus) ||
      stateRow.cycle_state_revision !== expectedStateRevision
    ) {
      return errorReply(409, "40001", "Conferência alterada. Atualize a consulta.");
    }

    // 3) Valida versão enviada e payload.
    const payloadRow = await deps.db
      .prepare(
        `SELECT s.payload_json
         FROM adult_declaration_versions v
         JOIN adult_declaration_submission_payloads s ON s.submission_id = v.id
         WHERE v.declaration_id = ? AND v.id = ?
         LIMIT 1`,
      )
      .bind(declarationId, submissionId)
      .first<{ payload_json: string }>();

    const submissionPayload = payloadRow
      ? parseStoredSubmissionPayload(payloadRow.payload_json)
      : null;
    if (!submissionPayload) {
      return errorReply(404, "P0002", "Versão enviada indisponível.");
    }

    if (
      !submissionPayload.fullName.trim() ||
      !submissionPayload.birthDate ||
      !isValidAdultBirthDate(submissionPayload.birthDate, now) ||
      !submissionPayload.sex ||
      !submissionPayload.maritalStatus ||
      !(
        (submissionPayload.mobile !== null && !submissionPayload.noPhone) ||
        (submissionPayload.mobile === null && submissionPayload.noPhone)
      )
    ) {
      return errorReply(400, "22023", "Versão enviada inválida.");
    }
    if (submissionPayload.cpf !== null && !isValidCpf(submissionPayload.cpf)) {
      return errorReply(400, "22023", "CPF da versão enviada inválido.");
    }

    // 4) Valida token examinado e HMAC contra ficha institucional atual.
    const tokenRow = await deps.db
      .prepare(
        `SELECT *
         FROM adult_conference_examined_tokens
         WHERE token_hash = ?
         LIMIT 1`,
      )
      .bind(tokenHash)
      .first<{
        token_hash: string;
        snapshot_mac: string;
        actor_id: string;
        declaration_id: string;
        cycle_id: string;
        submission_id: string;
        state_revision: number;
        assignment_revision: number;
        person_id: string;
        institutional_revision: number;
        membership_status: MembershipStatus;
        chosen_account_id: string | null;
        account_person_id: string | null;
        expires_at_ms: number;
      }>();

    if (
      !tokenRow ||
      tokenRow.actor_id !== actor.userId ||
      tokenRow.declaration_id !== declarationId ||
      tokenRow.cycle_id !== cycleId ||
      tokenRow.submission_id !== submissionId ||
      tokenRow.state_revision !== expectedStateRevision ||
      tokenRow.assignment_revision !== expectedAssignmentRevision ||
      tokenRow.person_id !== personId ||
      tokenRow.expires_at_ms <= now.getTime()
    ) {
      return errorReply(
        409,
        "40001",
        "Ficha examinada desatualizada ou expirada. Examine novamente antes de concluir.",
      );
    }

    const freshCandidate = await readExaminedCandidate({
      actorId: actor.userId,
      declarationId,
      cycleId,
      submissionId,
      stateRevision: expectedStateRevision,
      assignmentRevision: expectedAssignmentRevision,
      personId,
    });
    if (!freshCandidate) {
      return errorReply(409, "40001", "Conferência ou ficha institucional alterada.");
    }

    const expectedMac = await hmacSha256Hex(tokenBytes, freshCandidate.material);
    if (!constantTimeHexEqual(tokenRow.snapshot_mac, expectedMac)) {
      return errorReply(
        409,
        "40001",
        "A ficha institucional mudou desde o exame. Examine novamente antes de concluir.",
      );
    }

    // 5) Regras institucionais de membresia, CPF (D66) e vínculos.
    if (result === "fechado_como_membro" && freshCandidate.row.membership_status !== "ativo") {
      return errorReply(
        400,
        "22023",
        "Situação ativa exige ato institucional próprio antes de concluir como membro ativo.",
      );
    }

    const existingPendingCpfIntent = await deps.db
      .prepare(
        `SELECT 1 AS ok
         FROM adult_conference_cpf_withdrawal_intents
         WHERE person_id = ? AND state = 'pending'
         LIMIT 1`,
      )
      .bind(personId)
      .first<{ ok: number }>();

    if (
      result === "fechado_como_membro" &&
      submissionPayload.cpf !== null &&
      existingPendingCpfIntent
    ) {
      return errorReply(409, "40001", "Tratamento de CPF pendente para esta Pessoa.");
    }

    const existingLinkForPerson = await deps.db
      .prepare(
        `SELECT id, account_id
         FROM person_account_links
         WHERE person_id = ? AND status = 'confirmed' AND account_id IS NOT NULL
         LIMIT 1`,
      )
      .bind(personId)
      .first<{ id: string; account_id: string }>();

    const declarationAccountId = stateRow.declaration_account_id;
    if (
      declarationAccountId &&
      existingLinkForPerson &&
      existingLinkForPerson.account_id !== declarationAccountId
    ) {
      return errorReply(409, "40001", "Vínculo institucional conflitante para esta Pessoa.");
    }

    if (declarationAccountId) {
      const existingLinkForAccount = await deps.db
        .prepare(
          `SELECT person_id
           FROM person_account_links
           WHERE account_id = ? AND status = 'confirmed' AND person_id <> ?
           LIMIT 1`,
        )
        .bind(declarationAccountId, personId)
        .first<{ person_id: string }>();
      if (existingLinkForAccount) {
        return errorReply(409, "40001", "Conta declarante já vinculada a outra Pessoa.");
      }
    }

    if (linkAccount) {
      if (!declarationAccountId) {
        return errorReply(400, "22023", "Conta declarante indisponível para vínculo.");
      }
      const eligibleAccount = await deps.db
        .prepare(
          `SELECT 1 AS ok
           FROM users u
           JOIN profiles p ON p.id = u.id
           WHERE u.id = ?
             AND u.active = 1
             AND u.email_verified_at IS NOT NULL
             AND p.active = 1
           LIMIT 1`,
        )
        .bind(declarationAccountId)
        .first<{ ok: number }>();
      if (!eligibleAccount) {
        return errorReply(403, "42501", "Conta declarante indisponível para vínculo.");
      }
    }

    // 6) Calcula resoluções campo a campo (regra D109 + D66).
    const currentDetails = {
      sex: freshCandidate.row.sex,
      cpf: freshCandidate.row.cpf,
      mobile: freshCandidate.row.mobile,
      noPhone: freshCandidate.row.no_phone === null ? null : Boolean(freshCandidate.row.no_phone),
      fullAddress: freshCandidate.row.full_address,
      maritalStatus: freshCandidate.row.marital_status,
      childrenCount: freshCandidate.row.children_count,
    };

    const nextPerson = {
      fullName: freshCandidate.row.full_name,
      birthDate: freshCandidate.row.birth_date,
    };
    const nextDetails = { ...currentDetails };

    const resolutions: Array<{
      fieldKey: DecisionField;
      resolution: "declared_applied" | "same_value_preserved" | "pastoral_exception";
      valueChanged: boolean;
      exceptionReason: string | null;
    }> = [];
    const changedKeys: DecisionField[] = [];

    for (const key of DECISION_FIELDS) {
      let declaredPresent = false;
      let oldValue: unknown;
      let declaredValue: unknown;

      switch (key) {
        case "full_name":
          declaredPresent = Boolean(submissionPayload.fullName);
          oldValue = nextPerson.fullName;
          declaredValue = submissionPayload.fullName;
          break;
        case "birth_date":
          declaredPresent = submissionPayload.birthDate !== null;
          oldValue = nextPerson.birthDate;
          declaredValue = submissionPayload.birthDate;
          break;
        case "sex":
          declaredPresent = submissionPayload.sex !== null;
          oldValue = nextDetails.sex;
          declaredValue = submissionPayload.sex;
          break;
        case "cpf":
          declaredPresent = submissionPayload.cpf !== null;
          oldValue = nextDetails.cpf;
          declaredValue = submissionPayload.cpf;
          break;
        case "mobile_contact":
          declaredPresent = true;
          oldValue = { mobile: nextDetails.mobile, noPhone: nextDetails.noPhone };
          declaredValue = { mobile: submissionPayload.mobile, noPhone: submissionPayload.noPhone };
          break;
        case "full_address":
          declaredPresent = submissionPayload.fullAddress !== null;
          oldValue = nextDetails.fullAddress;
          declaredValue = submissionPayload.fullAddress;
          break;
        case "marital_status":
          declaredPresent = submissionPayload.maritalStatus !== null;
          oldValue = nextDetails.maritalStatus;
          declaredValue = submissionPayload.maritalStatus;
          break;
        case "children_count":
          declaredPresent = submissionPayload.childrenCount !== null;
          oldValue = nextDetails.childrenCount;
          declaredValue = submissionPayload.childrenCount;
          break;
      }

      if (!declaredPresent) {
        if (normalizedExceptions[key] !== undefined) {
          return errorReply(400, "22023", "Exceção não permitida em campo omitido na declaração.");
        }
        continue;
      }

      let reason: string | null = normalizedExceptions[key] ?? null;

      if (key === "cpf" && result === "fechado_nao_efetivado") {
        if (reason !== null) {
          return errorReply(400, "22023", "Retirada de CPF segue D66, não exceção D109.");
        }
        reason = "D66: CPF não aplicado; retirada pendente";
      }

      const selectedValue = reason !== null ? oldValue : declaredValue;

      if (reason !== null && MANDATORY_DECISION_FIELDS.has(key)) {
        const missingMandatory =
          key === "mobile_contact"
            ? (oldValue as { noPhone: boolean | null }).noPhone === null
            : oldValue === null || oldValue === "";
        if (missingMandatory) {
          return errorReply(
            400,
            "22023",
            "Exceção deixaria campo obrigatório da ficha incompleto.",
          );
        }
      }

      const valueChanged = JSON.stringify(oldValue) !== JSON.stringify(selectedValue);
      const resolution =
        reason !== null
          ? "pastoral_exception"
          : valueChanged
            ? "declared_applied"
            : "same_value_preserved";

      resolutions.push({
        fieldKey: key,
        resolution,
        valueChanged,
        exceptionReason: reason,
      });

      if (!valueChanged) continue;

      changedKeys.push(key);
      switch (key) {
        case "full_name":
          nextPerson.fullName = selectedValue as string;
          break;
        case "birth_date":
          nextPerson.birthDate = selectedValue as string;
          break;
        case "sex":
          nextDetails.sex = selectedValue as string;
          break;
        case "cpf":
          nextDetails.cpf = selectedValue as string;
          break;
        case "mobile_contact": {
          const contact = selectedValue as { mobile: string | null; noPhone: boolean };
          nextDetails.mobile = contact.mobile;
          nextDetails.noPhone = contact.noPhone;
          break;
        }
        case "full_address":
          nextDetails.fullAddress = selectedValue as string;
          break;
        case "marital_status":
          nextDetails.maritalStatus = selectedValue as string;
          break;
        case "children_count":
          nextDetails.childrenCount = selectedValue as number;
          break;
      }
    }

    const cpfWithdrawalRequired =
      result === "fechado_nao_efetivado" &&
      (freshCandidate.row.cpf !== null || submissionPayload.cpf !== null);

    await deps.beforeCommit?.("concludeConference");

    const commitNow = getNow();
    const commitNowIso = commitNow.toISOString();
    const commitNowMs = commitNow.getTime();
    const decisionId = crypto.randomUUID();
    const shouldCreateLink = linkAccount && !existingLinkForPerson && Boolean(declarationAccountId);
    const newLinkId = shouldCreateLink ? crypto.randomUUID() : null;
    const effectiveLinkId = existingLinkForPerson?.id ?? newLinkId;

    // Determina destinatário do aviso D36 (somente se houve campo alterado).
    let notifyAccountId: string | null = null;
    if (changedKeys.length > 0) {
      const candidateAccountId =
        existingLinkForPerson?.account_id ?? (shouldCreateLink ? declarationAccountId : null);
      if (candidateAccountId) {
        const activeTarget = await deps.db
          .prepare(
            `SELECT 1 AS ok
             FROM users u
             JOIN profiles p ON p.id = u.id
             WHERE u.id = ? AND u.active = 1 AND u.email_verified_at IS NOT NULL AND p.active = 1
             LIMIT 1`,
          )
          .bind(candidateAccountId)
          .first<{ ok: number }>();
        if (activeTarget) notifyAccountId = candidateAccountId;
      }
    }

    const statements: D1PreparedStatement[] = [
      // 1. Revalidação atômica da sessão ativa e validade do token examinado.
      assertLiveSessionStmt(actor, commitNowMs),
      deps.db
        .prepare(
          `INSERT INTO adult_recadastro_tx_guards (ok, code)
           SELECT CASE WHEN EXISTS (
             SELECT 1
             FROM adult_conference_examined_tokens t
             WHERE t.token_hash = ?
               AND t.expires_at_ms > ${effectiveTimeSql}
           ) THEN 1 ELSE 0 END, 'SNAPSHOT'`,
        )
        .bind(tokenHash, commitNowMs),
    ];

    if (shouldCreateLink && declarationAccountId) {
      statements.push(
        deps.db
          .prepare(
            `INSERT INTO adult_recadastro_tx_guards (ok, code)
             SELECT CASE WHEN EXISTS (
               SELECT 1
               FROM users u
               JOIN profiles p ON p.id = u.id
               WHERE u.id = ? AND u.active = 1 AND u.email_verified_at IS NOT NULL AND p.active = 1
             ) THEN 1 ELSE 0 END, 'AUTHZ'`,
          )
          .bind(declarationAccountId),
      );
    }

    // 2. Insere decisão ANTES de mutar persons/details/links para que o trigger
    // `adult_conference_decisions_before_insert` verifique o estado pré-escrita exato!
    statements.push(
      deps.db
        .prepare(
          `INSERT INTO adult_conference_decisions (
             id, declaration_id, cycle_id, examined_submission_id, person_id, result,
             decided_by_account_uuid, assigned_account_uuid, decided_at,
             identity_verification_method, identity_verified_by_account_uuid, identity_verified_at,
             decided_from_state_revision, assignment_revision, command_digest,
             examined_token_hash, link_requested, person_account_link_id, examined_contract_version
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 2)`,
        )
        .bind(
          decisionId,
          declarationId,
          cycleId,
          submissionId,
          personId,
          result,
          actor.userId,
          actor.userId,
          commitNowIso,
          identityMethod,
          actor.userId,
          commitNowIso,
          expectedStateRevision,
          expectedAssignmentRevision,
          commandDigest,
          tokenHash,
          linkAccount ? 1 : 0,
          existingLinkForPerson?.id ?? null,
        ),
    );

    // 3. Vínculo explícito de conta (quando solicitado e ainda ausente).
    if (shouldCreateLink && newLinkId && declarationAccountId) {
      statements.push(
        deps.db
          .prepare(
            `INSERT INTO person_account_links (
               id, person_id, account_id, status, verification_method, confirmed_by, confirmed_at
             ) VALUES (?, ?, ?, 'confirmed', ?, ?, ?)`,
          )
          .bind(
            newLinkId,
            personId,
            declarationAccountId,
            identityMethod,
            actor.userId,
            commitNowIso,
          ),
        deps.db
          .prepare(`UPDATE adult_conference_decisions SET person_account_link_id = ? WHERE id = ?`)
          .bind(newLinkId, decisionId),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             VALUES (?, 'person_account_link.confirmed', 'person_account_link', ?, ?)`,
          )
          .bind(actor.userId, newLinkId, JSON.stringify({ method: identityMethod })),
      );
    }

    // 4. Garante linha de person_adult_details e aplica alterações tipadas.
    if (freshCandidate.row.details_present === null) {
      statements.push(
        deps.db
          .prepare(
            `INSERT INTO person_adult_details (
               person_id, sex, cpf, mobile, no_phone, full_address, marital_status, children_count
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            personId,
            nextDetails.sex,
            nextDetails.cpf,
            nextDetails.mobile,
            nextDetails.noPhone === null ? null : nextDetails.noPhone ? 1 : 0,
            nextDetails.fullAddress,
            nextDetails.maritalStatus,
            nextDetails.childrenCount,
          ),
      );
    } else if (
      changedKeys.some((k) =>
        [
          "sex",
          "cpf",
          "mobile_contact",
          "full_address",
          "marital_status",
          "children_count",
        ].includes(k),
      )
    ) {
      statements.push(
        deps.db
          .prepare(
            `UPDATE person_adult_details
             SET sex = ?, cpf = ?, mobile = ?, no_phone = ?,
                 full_address = ?, marital_status = ?, children_count = ?
             WHERE person_id = ?`,
          )
          .bind(
            nextDetails.sex,
            nextDetails.cpf,
            nextDetails.mobile,
            nextDetails.noPhone === null ? null : nextDetails.noPhone ? 1 : 0,
            nextDetails.fullAddress,
            nextDetails.maritalStatus,
            nextDetails.childrenCount,
            personId,
          ),
      );
    }

    if (changedKeys.includes("full_name") || changedKeys.includes("birth_date")) {
      statements.push(
        deps.db
          .prepare(
            `UPDATE persons
             SET full_name = ?, birth_date = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(nextPerson.fullName, nextPerson.birthDate, commitNowIso, personId),
      );
    }

    // 5. Resoluções por campo e proveniência corrente (somente campos efetivamente mudados).
    for (const entry of resolutions) {
      statements.push(
        deps.db
          .prepare(
            `INSERT INTO adult_conference_field_resolutions (
               decision_id, field_key, resolution, value_changed, exception_reason
             ) VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(
            decisionId,
            entry.fieldKey,
            entry.resolution,
            entry.valueChanged ? 1 : 0,
            entry.exceptionReason,
          ),
      );
      if (entry.valueChanged) {
        statements.push(
          deps.db
            .prepare(
              `INSERT INTO person_adult_field_provenance (
                 person_id, field_key, source_decision_id, source_submission_id, source_kind, applied_at
               ) VALUES (?, ?, ?, ?, 'declaration', ?)
               ON CONFLICT (person_id, field_key) DO UPDATE SET
                 source_decision_id = excluded.source_decision_id,
                 source_submission_id = excluded.source_submission_id,
                 source_kind = excluded.source_kind,
                 applied_at = excluded.applied_at`,
            )
            .bind(personId, entry.fieldKey, decisionId, submissionId, commitNowIso),
        );
      }
    }

    // 6. Fecha o ciclo de conferência e registra auditoria.
    statements.push(
      deps.db
        .prepare(
          `UPDATE adult_conference_cycles
           SET status = ?, state_revision = state_revision + 1
           WHERE id = ? AND is_current = 1 AND state_revision = ?`,
        )
        .bind(result, cycleId, expectedStateRevision),
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           VALUES (?, 'recadastro.conference_decided', 'adult_declaration', ?, ?)`,
        )
        .bind(
          actor.userId,
          declarationId,
          JSON.stringify({
            cycle_id: cycleId,
            decision_id: decisionId,
            submission_id: submissionId,
            person_id: personId,
            result,
            changed_fields: changedKeys,
            person_account_link_id: effectiveLinkId,
          }),
        ),
    );

    if (cpfWithdrawalRequired) {
      statements.push(
        deps.db
          .prepare(
            `INSERT INTO adult_conference_cpf_withdrawal_intents (decision_id, person_id, created_at)
             VALUES (?, ?, ?)`,
          )
          .bind(decisionId, personId, commitNowIso),
      );
    }

    // 7. Aviso D36 (notificação interna + intento durável; sem envio externo de e-mail).
    if (changedKeys.length > 0) {
      if (notifyAccountId) {
        const notificationId = crypto.randomUUID();
        statements.push(
          deps.db
            .prepare(
              `INSERT INTO notifications (id, user_id, title, body, target_path, event_type, created_at)
               VALUES (?, ?, 'Cadastro institucional atualizado',
                 'Uma atualização cadastral foi realizada. Acesse o atendimento pastoral para esclarecimentos.',
                 '/dashboard/meus-dados', 'adult_cadastro_changed', ?)`,
            )
            .bind(notificationId, notifyAccountId, commitNowIso),
          deps.db
            .prepare(
              `INSERT INTO adult_conference_notice_intents (
                 decision_id, recipient_account_id, portal_notification_id, email_state, manual_state, created_at
               ) VALUES (?, ?, ?, 'pending', 'not_applicable', ?)`,
            )
            .bind(decisionId, notifyAccountId, notificationId, commitNowIso),
        );
      } else {
        statements.push(
          deps.db
            .prepare(
              `INSERT INTO adult_conference_notice_intents (
                 decision_id, recipient_account_id, portal_notification_id, email_state, manual_state, created_at
               ) VALUES (?, NULL, NULL, 'not_applicable', 'required', ?)`,
            )
            .bind(decisionId, commitNowIso),
        );
      }
    }

    try {
      await deps.db.batch(statements);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_UNAUTHORIZED") || msg.includes("ERR_NOT_ASSIGNED")) {
        return errorReply(403, "42501", "Responsável pastoral indisponível.");
      }
      if (msg.includes("ERR_MEMBERSHIP_NOT_ACTIVE")) {
        return errorReply(
          400,
          "22023",
          "Situação ativa exige ato institucional próprio antes de concluir como membro ativo.",
        );
      }
      if (msg.includes("ERR_CPF_UNAVAILABLE")) {
        return errorReply(400, "22023", "CPF indisponível para esta situação.");
      }
      if (
        msg.includes("ERR_SNAPSHOT_STALE") ||
        msg.includes("ERR_CONFLICT") ||
        /UNIQUE constraint failed/i.test(msg)
      ) {
        return errorReply(
          409,
          "40001",
          "A conferência ou a ficha institucional mudou antes da efetivação. Releia e examine novamente.",
        );
      }
      throw error;
    }

    const receipt = await readDecisionReceipt(decisionId);
    const responsePayload: DecisionResult = {
      declarationId,
      cycleId,
      stateRevision: expectedStateRevision + 1,
      status: result as ClosedResult,
      decisionId,
      changed: true,
      cpfWithdrawalPending: receipt.cpfWithdrawalPending,
      notice: receipt.notice,
    };
    return jsonReply(responsePayload);
  }

  async function handleConferenceState(request: Request, declarationId: string): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();

    const url = new URL(request.url);
    const closedCycleId = url.searchParams.get("closedCycleId")?.trim() ?? "";
    if (!isValidUuid(declarationId) || !isValidUuid(closedCycleId)) {
      return errorReply(400, "22023", "Contexto de ciclo inválido.");
    }

    const requested = await deps.db
      .prepare(
        `SELECT
           c.id AS cycle_id,
           c.status,
           c.state_revision,
           EXISTS (
             SELECT 1 FROM adult_conference_decisions x
             WHERE x.cycle_id = c.id AND x.result = c.status
           ) AS has_decision
         FROM adult_conference_cycles c
         WHERE c.declaration_id = ?
           AND c.id = ?
           AND c.status IN ('fechado_como_membro', 'fechado_nao_efetivado')
         LIMIT 1`,
      )
      .bind(declarationId, closedCycleId)
      .first<{
        cycle_id: string;
        status: ClosedResult;
        state_revision: number;
        has_decision: number;
      }>();

    const current = await deps.db
      .prepare(
        `SELECT id AS cycle_id, status, state_revision, reopened_from_cycle_id
         FROM adult_conference_cycles
         WHERE declaration_id = ? AND is_current = 1
         LIMIT 1`,
      )
      .bind(declarationId)
      .first<{
        cycle_id: string;
        status: AdultConferenceStatus;
        state_revision: number;
        reopened_from_cycle_id: string | null;
      }>();

    if (!requested || !current) {
      return errorReply(404, "P0002", "Ciclo não encontrado.");
    }

    const state: ConferenceState = {
      declarationId,
      requestedClosedCycle: {
        cycleId: requested.cycle_id,
        status: requested.status,
        stateRevision: requested.state_revision,
        hasDecision: Boolean(requested.has_decision),
      },
      currentCycle: {
        cycleId: current.cycle_id,
        status: current.status,
        stateRevision: current.state_revision,
        reopenedFromCycleId: current.reopened_from_cycle_id,
      },
    };
    return jsonReply(state);
  }

  async function handleClosedHistory(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();

    const url = new URL(request.url);
    const pageRaw = Number(url.searchParams.get("page") ?? "1");
    const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "25");
    const search = (url.searchParams.get("search") ?? "").trim();

    if (
      !Number.isSafeInteger(pageRaw) ||
      pageRaw < 1 ||
      pageRaw > 10000 ||
      !Number.isSafeInteger(pageSizeRaw) ||
      pageSizeRaw < 1 ||
      pageSizeRaw > 50 ||
      search.length > 100
    ) {
      return errorReply(400, "22023", "Filtro ou paginação inválidos.");
    }

    const pattern = search ? `%${escapeLikePattern(search)}%` : null;
    const whereSql = pattern ? "WHERE lower(p.full_name) LIKE lower(?) ESCAPE '\\'" : "";

    const totalRow = await deps.db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM adult_conference_decisions x
         JOIN persons p ON p.id = x.person_id
         ${whereSql}`,
      )
      .bind(...(pattern ? [pattern] : []))
      .first<{ total: number }>();

    const { results } = await deps.db
      .prepare(
        `SELECT
           x.id AS decision_id,
           x.declaration_id,
           x.cycle_id,
           c.cycle_number,
           x.result,
           x.decided_at,
           x.person_id,
           p.full_name AS person_name
         FROM adult_conference_decisions x
         JOIN adult_conference_cycles c ON c.id = x.cycle_id
         JOIN persons p ON p.id = x.person_id
         ${whereSql}
         ORDER BY x.decided_at DESC, x.id DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(...(pattern ? [pattern] : []), pageSizeRaw, (pageRaw - 1) * pageSizeRaw)
      .all<{
        decision_id: string;
        declaration_id: string;
        cycle_id: string;
        cycle_number: number;
        result: ClosedResult;
        decided_at: string;
        person_id: string;
        person_name: string;
      }>();

    const items: ClosedHistoryItem[] = results.map((row) => ({
      decisionId: row.decision_id,
      declarationId: row.declaration_id,
      cycleId: row.cycle_id,
      cycleNumber: row.cycle_number,
      result: row.result,
      decidedAt: row.decided_at,
      personId: row.person_id,
      personName: row.person_name,
    }));

    const page: ClosedHistoryPage = {
      page: pageRaw,
      pageSize: pageSizeRaw,
      total: totalRow?.total ?? 0,
      items,
    };
    return jsonReply(page);
  }

  async function handleReopenConference(
    request: Request,
    declarationId: string,
  ): Promise<Response> {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isPastoralReviewer) return pastoralDeniedReply();
    if (!isValidUuid(declarationId)) {
      return errorReply(400, "22023", "Reabertura inválida.");
    }

    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return errorReply(parsedBody.status, "22023", "Reabertura inválida.");
    const body = asObject(parsedBody.value);
    const closedCycleId = body?.closedCycleId;
    const expectedStateRevision = body?.expectedStateRevision;

    if (
      !isValidUuid(closedCycleId) ||
      typeof expectedStateRevision !== "number" ||
      !Number.isSafeInteger(expectedStateRevision) ||
      expectedStateRevision < 1
    ) {
      return errorReply(400, "22023", "Reabertura inválida.");
    }

    const currentCycle = await deps.db
      .prepare(
        `SELECT id, cycle_number, reopened_from_cycle_id, reopened_by_account_uuid, is_current, status, state_revision
         FROM adult_conference_cycles
         WHERE declaration_id = ? AND is_current = 1
         LIMIT 1`,
      )
      .bind(declarationId)
      .first<{
        id: string;
        cycle_number: number;
        reopened_from_cycle_id: string | null;
        reopened_by_account_uuid: string | null;
        is_current: number;
        status: AdultConferenceStatus;
        state_revision: number;
      }>();

    if (!currentCycle) return errorReply(404, "P0002", "Ciclo indisponível.");

    const closedCycle =
      currentCycle.id === closedCycleId
        ? currentCycle
        : await deps.db
            .prepare(
              `SELECT id, cycle_number, reopened_from_cycle_id, reopened_by_account_uuid, is_current, status, state_revision
               FROM adult_conference_cycles
               WHERE declaration_id = ? AND id = ?
               LIMIT 1`,
            )
            .bind(declarationId, closedCycleId)
            .first<{
              id: string;
              cycle_number: number;
              reopened_from_cycle_id: string | null;
              reopened_by_account_uuid: string | null;
              is_current: number;
              status: AdultConferenceStatus;
              state_revision: number;
            }>();

    if (!closedCycle) return errorReply(409, "40001", "Ciclo alterado.");

    const hasDecision = await deps.db
      .prepare(
        `SELECT 1 AS ok
         FROM adult_conference_decisions
         WHERE declaration_id = ? AND cycle_id = ? AND result = ?
         LIMIT 1`,
      )
      .bind(declarationId, closedCycle.id, closedCycle.status)
      .first<{ ok: number }>();

    if (
      closedCycle.state_revision !== expectedStateRevision ||
      (closedCycle.status !== "fechado_como_membro" &&
        closedCycle.status !== "fechado_nao_efetivado") ||
      !hasDecision
    ) {
      return errorReply(409, "40001", "Ciclo alterado.");
    }

    // Retry exato idempotente.
    if (currentCycle.id !== closedCycle.id) {
      if (
        !closedCycle.is_current &&
        currentCycle.reopened_from_cycle_id === closedCycle.id &&
        currentCycle.reopened_by_account_uuid === actor.userId &&
        currentCycle.cycle_number === closedCycle.cycle_number + 1 &&
        currentCycle.status === "aguardando_conferencia"
      ) {
        const replay: ReopenResult = {
          declarationId,
          cycleId: currentCycle.id,
          stateRevision: currentCycle.state_revision,
          status: "aguardando_conferencia",
          changed: false,
        };
        return jsonReply(replay);
      }
      return errorReply(409, "40001", "Ciclo já reaberto ou alterado.");
    }

    await deps.beforeCommit?.("reopenConference");

    const commitNow = getNow();
    const commitNowIso = commitNow.toISOString();
    const commitNowMs = commitNow.getTime();
    const newCycleId = crypto.randomUUID();
    const nextCycleNumber = closedCycle.cycle_number + 1;

    try {
      await deps.db.batch([
        assertLiveSessionStmt(actor, commitNowMs),
        assertPastoralReviewerStmt(actor.userId),
        deps.db
          .prepare(
            `INSERT INTO adult_recadastro_tx_guards (ok, code)
             SELECT CASE WHEN EXISTS (
               SELECT 1
               FROM adult_conference_cycles c
               JOIN adult_conference_decisions x
                 ON x.declaration_id = c.declaration_id AND x.cycle_id = c.id AND x.result = c.status
               WHERE c.id = ?
                 AND c.declaration_id = ?
                 AND c.is_current = 1
                 AND c.state_revision = ?
                 AND c.status IN ('fechado_como_membro', 'fechado_nao_efetivado')
             ) THEN 1 ELSE 0 END, 'CONFLICT'`,
          )
          .bind(closedCycleId, declarationId, expectedStateRevision),
        deps.db
          .prepare(
            `UPDATE adult_conference_cycles
             SET is_current = 0
             WHERE id = ? AND declaration_id = ? AND is_current = 1 AND state_revision = ?`,
          )
          .bind(closedCycleId, declarationId, expectedStateRevision),
        deps.db
          .prepare(
            `INSERT INTO adult_conference_cycles (
               id, declaration_id, cycle_number, reopened_from_cycle_id,
               reopened_by_account_uuid, opened_at, is_current, status, state_revision
             ) VALUES (?, ?, ?, ?, ?, ?, 1, 'aguardando_conferencia', 1)`,
          )
          .bind(
            newCycleId,
            declarationId,
            nextCycleNumber,
            closedCycleId,
            actor.userId,
            commitNowIso,
          ),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             VALUES (?, 'recadastro.conference_reopened', 'adult_declaration', ?, ?)`,
          )
          .bind(
            actor.userId,
            declarationId,
            JSON.stringify({
              closed_cycle_id: closedCycleId,
              new_cycle_id: newCycleId,
              expected_state_revision: expectedStateRevision,
            }),
          ),
      ]);
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SESSION_EXPIRED")) return unauthenticatedReply();
      if (msg.includes("ERR_UNAUTHORIZED")) return pastoralDeniedReply();
      if (msg.includes("ERR_CONFLICT") || /UNIQUE constraint failed/i.test(msg)) {
        return errorReply(409, "40001", "Ciclo já reaberto ou alterado.");
      }
      throw error;
    }

    const result: ReopenResult = {
      declarationId,
      cycleId: newCycleId,
      stateRevision: 1,
      status: "aguardando_conferencia",
      changed: true,
    };
    return jsonReply(result);
  }

  return {
    handleMyDeclaration,
    handleSaveMyDraft,
    handleSubmitMyDeclaration,
    handleMyOfficialPerson,
    handleNotices,
    handlePastoralAccess,
    handlePastoralQueue,
    handlePastoralAssignees,
    handlePastoralDetail,
    handlePastoralAssign,
    handlePastoralPending,
    handlePersons,
    handleUpdatePersonMembership,
    handleCandidateSnapshot,
    handleConcludeConference,
    handleConferenceState,
    handleClosedHistory,
    handleReopenConference,
  };
}
