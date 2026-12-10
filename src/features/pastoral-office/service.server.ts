import type { ActiveSessionContext } from "@/server/auth";
import {
  computeSelfChangeUntilIso,
  formatRecifeNotificationSlot,
  isSelfChangeAllowed,
  isValidRecifeDate,
  MAX_POLICY_CUTOFF_HOURS,
  MS_PER_HOUR,
  recifeDateTimeToUtcMs,
  validateAndPreviewRecifePeriod,
} from "./recife";
import type {
  OpenSlotItem,
  PastoralOfficeAccess,
  PastoralOfficeAttendeeKind,
  PastoralOfficeBookedByRole,
  PastoralOfficeBookingItem,
  PastoralOfficeBookingScope,
  PastoralOfficeBookingStatus,
  PastoralOfficeModality,
  PastoralOfficeNote,
  PastoralOfficeSlotStatus,
  PastorSlotItem,
  PortalAccountSuggestion,
} from "./types";

export interface PastoralOfficeServiceDeps {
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
  isAttendant: boolean;
  isSecretary: boolean;
  isAdmin: boolean;
}

interface SlotRow {
  id: string;
  pastor_id: string;
  starts_at: string;
  ends_at: string;
  starts_at_ms: number;
  ends_at_ms: number;
  recife_date: string;
  recife_start_time: string;
  recife_end_time: string;
  timezone: "America/Recife";
  modality: PastoralOfficeModality;
  location_hint: string | null;
  status: PastoralOfficeSlotStatus;
}

interface OpenSlotRow extends SlotRow {
  pastor_name: string;
}

interface PastorSlotRow extends SlotRow {
  active_booking_id: string | null;
  active_booking_status: PastoralOfficeBookingStatus | null;
  active_attendee_name: string | null;
}

interface BookingRow {
  id: string;
  slot_id: string;
  pastor_id: string;
  previous_booking_id: string | null;
  status: PastoralOfficeBookingStatus;
  booked_by_user_id: string;
  booked_by_role: PastoralOfficeBookedByRole;
  booked_on_behalf: number;
  attendee_kind: PastoralOfficeAttendeeKind;
  attendee_user_id: string | null;
  attendee_name: string;
  attendee_contact: string | null;
  reason_summary: string | null;
  cancelled_by_user_id: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ListedBookingRow extends BookingRow {
  pastor_name: string;
  booked_by_name: string;
  starts_at: string;
  ends_at: string;
  starts_at_ms: number;
  ends_at_ms: number;
  recife_date: string;
  recife_start_time: string;
  recife_end_time: string;
  timezone: "America/Recife";
  modality: PastoralOfficeModality;
  location_hint: string | null;
  next_booking_id: string | null;
  pastor_is_active_attendant: number;
  notes_count: number | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_MODALITIES = new Set<PastoralOfficeModality>(["presencial", "online", "a_combinar"]);
const VALID_SCOPES = new Set<PastoralOfficeBookingScope>(["mine", "secretary", "pastor"]);
const MAX_REQUEST_BODY_BYTES = 32 * 1024;

const BASE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function activeGlobalRoleExistsSql(userExpr: string, rolePredicateSql: string): string {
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
      AND ${rolePredicateSql}
  )`;
}

const ACTIVE_ACCOUNT_EXISTS_SQL = `EXISTS (
  SELECT 1
  FROM users au
  JOIN profiles ap ON ap.id = au.id
  WHERE au.id = ?
    AND au.active = 1
    AND au.email_verified_at IS NOT NULL
    AND ap.active = 1
)`;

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
  if (!originHeader || originHeader !== url.origin) {
    return false;
  }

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

function cleanOptionalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? "");
}

function normalizeDisplayName(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  return trimmed.length >= 2 ? trimmed : "Usuário do portal";
}

function escapeLikePattern(term: string): string {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function createPastoralOfficeService(deps: PastoralOfficeServiceDeps) {
  const getNow = () => deps.now?.() ?? new Date();
  // D1 can queue a batch after the Worker evaluated the deadline.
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
      isAttendant: isPastor || isElder,
      isSecretary: roleSet.has("secretary"),
      isAdmin: roleSet.has("admin"),
    };
  }

  async function isActiveGlobalAttendant(userId: string): Promise<boolean> {
    const row = await deps.db
      .prepare(
        `SELECT 1 AS ok
         FROM users u
         JOIN profiles p ON p.id = u.id
         JOIN user_roles ur ON ur.user_id = u.id
         WHERE u.id = ?
           AND u.active = 1
           AND u.email_verified_at IS NOT NULL
           AND p.active = 1
           AND ur.active = 1
           AND ur.scope_type IS NULL
           AND ur.scope_id IS NULL
           AND ur.role IN ('pastor', 'elder')
         LIMIT 1`,
      )
      .bind(userId)
      .first<{ ok: number }>();
    return Boolean(row);
  }

  async function readPolicyCutoffHours(): Promise<number> {
    const row = await deps.db
      .prepare("SELECT cutoff_hours FROM pastoral_office_policy WHERE singleton = 1")
      .first<{ cutoff_hours: number }>();
    if (!row || !Number.isSafeInteger(row.cutoff_hours) || row.cutoff_hours < 0) {
      throw new Error("Política de prazo do gabinete não inicializada.");
    }
    return row.cutoff_hours;
  }

  function unauthenticatedReply(): Response {
    return errorReply(401, "401", "Conta ativa obrigatória para acessar o gabinete pastoral.");
  }

  function ensureSameOriginOrReply(request: Request): Response | null {
    if (!hasValidSameOrigin(request)) {
      return errorReply(403, "42501", "Origem da requisição inválida.");
    }
    return null;
  }

  async function handleAccess(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);
    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();

    const payload: PastoralOfficeAccess = {
      userId: actor.userId,
      fullName: actor.fullName,
      isAttendant: actor.isAttendant,
      isSecretary: actor.isSecretary,
      isAdmin: actor.isAdmin,
    };
    return jsonReply(payload);
  }

  async function handleListOpenSlots(request: Request, actor: ActorState, nowMs: number) {
    const url = new URL(request.url);
    const pastorIdParam = url.searchParams.get("pastorId")?.trim() || null;
    const fromDate = url.searchParams.get("fromDate")?.trim() || null;
    const toDate = url.searchParams.get("toDate")?.trim() || null;

    if (pastorIdParam && !isValidUuid(pastorIdParam)) {
      return errorReply(400, "22023", "Identificador de atendente inválido.");
    }
    if (fromDate && !isValidRecifeDate(fromDate)) {
      return errorReply(400, "22023", "Data inicial inválida.");
    }
    if (toDate && !isValidRecifeDate(toDate)) {
      return errorReply(400, "22023", "Data final inválida.");
    }

    const { results } = await deps.db
      .prepare(
        `SELECT
           s.id, s.pastor_id, p.full_name AS pastor_name,
           s.starts_at, s.ends_at, s.starts_at_ms, s.ends_at_ms,
           s.recife_date, s.recife_start_time, s.recife_end_time,
           s.timezone, s.modality, s.location_hint, s.status
         FROM pastoral_office_slots s
         JOIN users u ON u.id = s.pastor_id AND u.active = 1 AND u.email_verified_at IS NOT NULL
         JOIN profiles p ON p.id = s.pastor_id AND p.active = 1
         WHERE s.status = 'open'
           AND s.starts_at_ms > ?
           AND EXISTS (
             SELECT 1
             FROM user_roles ur
             WHERE ur.user_id = s.pastor_id
               AND ur.active = 1
               AND ur.scope_type IS NULL
               AND ur.scope_id IS NULL
               AND ur.role IN ('pastor', 'elder')
           )
           AND (? IS NULL OR s.pastor_id = ?)
           AND (? IS NULL OR s.recife_date >= ?)
           AND (? IS NULL OR s.recife_date <= ?)
         ORDER BY s.starts_at_ms ASC, p.full_name ASC`,
      )
      .bind(nowMs, pastorIdParam, pastorIdParam, fromDate, fromDate, toDate, toDate)
      .all<OpenSlotRow>();

    const items: OpenSlotItem[] = results.map((row) => {
      const isOwn = row.pastor_id === actor.userId;
      return {
        id: row.id,
        pastor_id: row.pastor_id,
        pastor_name: row.pastor_name,
        starts_at: row.starts_at,
        ends_at: row.ends_at,
        recife_date: row.recife_date,
        recife_start_time: row.recife_start_time,
        recife_end_time: row.recife_end_time,
        timezone: "America/Recife",
        modality: row.modality,
        location_hint: row.location_hint,
        status: "open",
        is_own_slot: isOwn,
        can_book_self: !isOwn,
        can_book_on_behalf: actor.isSecretary || (actor.isAttendant && isOwn),
      };
    });

    return jsonReply(items);
  }

  async function handleListMySlots(request: Request, actor: ActorState, nowMs: number) {
    if (!actor.isAttendant) {
      return errorReply(
        403,
        "42501",
        "Somente pastores e presbíteros ativos podem consultar sua grade de vagas.",
      );
    }

    const url = new URL(request.url);
    const includePast =
      url.searchParams.get("includePast") === "1" || url.searchParams.get("includePast") === "true";

    const { results } = await deps.db
      .prepare(
        `SELECT
           s.id, s.pastor_id, s.starts_at, s.ends_at, s.starts_at_ms, s.ends_at_ms,
           s.recife_date, s.recife_start_time, s.recife_end_time,
           s.timezone, s.modality, s.location_hint, s.status,
           b.id AS active_booking_id,
           b.status AS active_booking_status,
           b.attendee_name AS active_attendee_name
         FROM pastoral_office_slots s
         LEFT JOIN pastoral_office_bookings b
           ON b.slot_id = s.id AND b.status IN ('confirmed', 'completed')
         WHERE s.pastor_id = ?
           AND (? = 1 OR s.ends_at_ms >= ?)
         ORDER BY s.starts_at_ms ASC`,
      )
      .bind(actor.userId, includePast ? 1 : 0, nowMs)
      .all<PastorSlotRow>();

    const items: PastorSlotItem[] = results.map((row) => ({
      id: row.id,
      pastor_id: row.pastor_id,
      starts_at: row.starts_at,
      ends_at: row.ends_at,
      recife_date: row.recife_date,
      recife_start_time: row.recife_start_time,
      recife_end_time: row.recife_end_time,
      timezone: "America/Recife",
      modality: row.modality,
      location_hint: row.location_hint,
      status: row.status,
      active_booking_id: row.active_booking_id ?? null,
      active_booking_status: row.active_booking_status ?? null,
      active_attendee_name: row.active_attendee_name ?? null,
    }));

    return jsonReply(items);
  }

  async function handleCreateSlots(request: Request) {
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const nowDate = getNow();
    const actor = await resolveLiveActor(nowDate.getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isAttendant) {
      return errorReply(
        403,
        "42501",
        "Somente pastores e presbíteros ativos podem disponibilizar períodos de gabinete.",
      );
    }

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) {
      return errorReply(parsed.status, "22023", "Corpo da requisição inválido.");
    }
    if (!parsed.value || typeof parsed.value !== "object") {
      return errorReply(400, "22023", "Informe os dados do período no horário de Recife.");
    }

    const body = parsed.value as Record<string, unknown>;
    const recifeDate = typeof body.recifeDate === "string" ? body.recifeDate.trim() : "";
    const startTime = typeof body.startTime === "string" ? body.startTime.trim() : "";
    const endTime = typeof body.endTime === "string" ? body.endTime.trim() : "";
    const rawDuration = body.slotDurationMinutes;
    const slotDurationMinutes =
      rawDuration === null || rawDuration === undefined
        ? null
        : typeof rawDuration === "number"
          ? rawDuration
          : NaN;
    const modality =
      typeof body.modality === "string"
        ? (body.modality.trim() as PastoralOfficeModality)
        : "presencial";
    const locationHint = cleanOptionalText(body.locationHint);

    if (!VALID_MODALITIES.has(modality)) {
      return errorReply(400, "22023", "Modalidade de atendimento inválida.");
    }
    if (locationHint !== null && locationHint.length > 120) {
      return errorReply(400, "22023", "O local ou orientação deve ter no máximo 120 caracteres.");
    }
    if (slotDurationMinutes !== null && !Number.isSafeInteger(slotDurationMinutes)) {
      return errorReply(400, "22023", "A duração de cada vaga deve ficar entre 15 e 480 minutos.");
    }

    const check = validateAndPreviewRecifePeriod({
      recifeDate,
      startTime,
      endTime,
      slotDurationMinutes,
      now: nowDate,
    });
    if (!check.valid) {
      return errorReply(400, "22023", check.error ?? "Verifique os dados informados.");
    }

    await deps.beforeCommit?.("createSlots");

    const commitNow = getNow();
    const commitNowMs = commitNow.getTime();
    const commitNowIso = commitNow.toISOString();

    const firstStartMs = recifeDateTimeToUtcMs(recifeDate, check.previewSlots[0].start);
    if (firstStartMs === null || firstStartMs <= commitNowMs) {
      return errorReply(400, "22023", "Escolha uma data e hora futuras no horário de Recife.");
    }

    const toCreate = check.previewSlots.map((slot) => {
      const startsAtMs = recifeDateTimeToUtcMs(recifeDate, slot.start)!;
      const endsAtMs = recifeDateTimeToUtcMs(recifeDate, slot.end)!;
      return {
        id: crypto.randomUUID(),
        startsAtMs,
        endsAtMs,
        startsAtIso: new Date(startsAtMs).toISOString(),
        endsAtIso: new Date(endsAtMs).toISOString(),
        start: slot.start,
        end: slot.end,
      };
    });

    const attendantCheckSql = activeGlobalRoleExistsSql("?", "ur.role IN ('pastor', 'elder')");
    const statements: D1PreparedStatement[] = toCreate.map((slot) =>
      deps.db
        .prepare(
          `INSERT INTO pastoral_office_slots (
             id, pastor_id, starts_at, ends_at, starts_at_ms, ends_at_ms,
             recife_date, recife_start_time, recife_end_time,
             timezone, modality, location_hint, status, created_at, updated_at
           )
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'America/Recife', ?, ?, 'open', ?, ?
           WHERE ${liveSessionSql}
             AND ${attendantCheckSql}`,
        )
        .bind(
          slot.id,
          actor.userId,
          slot.startsAtIso,
          slot.endsAtIso,
          slot.startsAtMs,
          slot.endsAtMs,
          recifeDate,
          slot.start,
          slot.end,
          modality,
          locationHint,
          commitNowIso,
          commitNowIso,
          actor.session.tokenHash,
          actor.userId,
          commitNowMs,
          actor.userId,
        ),
    );

    statements.push(
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           SELECT ?, 'pastoral_office.slots_created', 'pastoral_office_slot', ?, ?
           WHERE changes() = 1`,
        )
        .bind(
          actor.userId,
          toCreate[0].id,
          JSON.stringify({
            slot_count: toCreate.length,
            recife_date: recifeDate,
            modality,
          }),
        ),
    );

    try {
      const results = await deps.db.batch(statements);
      const insertedAll = toCreate.every((_, index) => (results[index]?.meta.changes ?? 0) === 1);
      if (!insertedAll) {
        const refreshed = await resolveLiveActor(getNow().getTime());
        if (!refreshed) return unauthenticatedReply();
        return errorReply(
          403,
          "42501",
          "Somente pastores e presbíteros ativos podem disponibilizar períodos de gabinete.",
        );
      }
    } catch (error) {
      const msg = errorMessageOf(error);
      if (msg.includes("ERR_SLOT_CONFLICT")) {
        return errorReply(
          409,
          "23505",
          "Já existe uma vaga ativa sua que conflita com esse horário em Recife.",
        );
      }
      if (msg.includes("ERR_NOT_ATTENDANT")) {
        return errorReply(
          403,
          "42501",
          "Somente pastores e presbíteros ativos podem disponibilizar períodos de gabinete.",
        );
      }
      throw error;
    }

    const created: PastorSlotItem[] = toCreate.map((slot) => ({
      id: slot.id,
      pastor_id: actor.userId,
      starts_at: slot.startsAtIso,
      ends_at: slot.endsAtIso,
      recife_date: recifeDate,
      recife_start_time: slot.start,
      recife_end_time: slot.end,
      timezone: "America/Recife",
      modality,
      location_hint: locationHint,
      status: "open",
      active_booking_id: null,
      active_booking_status: null,
      active_attendee_name: null,
    }));

    return jsonReply(created, 201);
  }

  async function handleSlotsCollection(request: Request): Promise<Response> {
    if (request.method === "GET") {
      const nowMs = getNow().getTime();
      const actor = await resolveLiveActor(nowMs);
      if (!actor) return unauthenticatedReply();
      const url = new URL(request.url);
      if (url.searchParams.get("mine") === "1" || url.searchParams.get("mine") === "true") {
        return handleListMySlots(request, actor, nowMs);
      }
      return handleListOpenSlots(request, actor, nowMs);
    }

    if (request.method === "POST") {
      return handleCreateSlots(request);
    }

    return methodNotAllowed(["GET", "POST"]);
  }

  async function handleSlotItem(request: Request, slotId: string): Promise<Response> {
    if (request.method !== "DELETE") return methodNotAllowed(["DELETE"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    if (!isValidUuid(slotId)) {
      return errorReply(400, "22023", "Identificador de vaga inválido.");
    }

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    if (!actor.isAttendant) {
      return errorReply(403, "42501", "Somente o atendente responsável pode encerrar esta vaga.");
    }

    await deps.beforeCommit?.("cancelSlot");

    const commitNow = getNow();
    const commitNowMs = commitNow.getTime();
    const commitNowIso = commitNow.toISOString();
    const attendantCheckSql = activeGlobalRoleExistsSql("?", "ur.role IN ('pastor', 'elder')");

    const results = await deps.db.batch([
      deps.db
        .prepare(
          `UPDATE pastoral_office_slots
           SET status = 'cancelled', updated_at = ?
           WHERE id = ?
             AND pastor_id = ?
             AND status = 'open'
             AND ${liveSessionSql}
             AND ${attendantCheckSql}`,
        )
        .bind(
          commitNowIso,
          slotId,
          actor.userId,
          actor.session.tokenHash,
          actor.userId,
          commitNowMs,
          actor.userId,
        ),
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           SELECT ?, 'pastoral_office.slot_cancelled', 'pastoral_office_slot', ?, '{}'
           WHERE changes() = 1`,
        )
        .bind(actor.userId, slotId),
    ]);

    if ((results[0]?.meta.changes ?? 0) === 1) {
      return jsonReply({ id: slotId, status: "cancelled" });
    }

    const refreshed = await resolveLiveActor(getNow().getTime());
    if (!refreshed) return unauthenticatedReply();
    if (!refreshed.isAttendant) {
      return errorReply(403, "42501", "Somente o atendente responsável pode encerrar esta vaga.");
    }

    const slot = await deps.db
      .prepare("SELECT id, pastor_id, status FROM pastoral_office_slots WHERE id = ?")
      .bind(slotId)
      .first<{ id: string; pastor_id: string; status: PastoralOfficeSlotStatus }>();

    if (!slot || slot.pastor_id !== refreshed.userId) {
      return errorReply(403, "42501", "Vaga não encontrada ou sem permissão para encerrar.");
    }
    if (slot.status === "booked") {
      return errorReply(
        400,
        "22023",
        "Esta vaga já está reservada. Escolha cancelar ou remarcar o agendamento para bloquear a vaga.",
      );
    }
    return errorReply(400, "22023", "Esta vaga já foi encerrada.");
  }

  async function handleListBookings(request: Request, actor: ActorState, nowMs: number) {
    const url = new URL(request.url);
    const scopeParam = (url.searchParams.get("scope")?.trim() ||
      "mine") as PastoralOfficeBookingScope;

    if (!VALID_SCOPES.has(scopeParam)) {
      return errorReply(400, "22023", "Escopo de consulta inválido.");
    }
    if (scopeParam === "secretary" && !actor.isSecretary) {
      return errorReply(
        403,
        "42501",
        "Somente a secretaria ativa pode consultar a agenda operacional do gabinete.",
      );
    }
    if (scopeParam === "pastor" && !actor.isAttendant) {
      return errorReply(
        403,
        "42501",
        "Somente pastores e presbíteros ativos podem consultar seus atendimentos de gabinete.",
      );
    }

    const cutoffHours = await readPolicyCutoffHours();
    const pastorIsAttendantSql = activeGlobalRoleExistsSql(
      "b.pastor_id",
      "ur.role IN ('pastor', 'elder')",
    );

    let whereSql = "";
    const binds: unknown[] = [];

    if (scopeParam === "pastor") {
      whereSql = "b.pastor_id = ?";
    } else if (scopeParam === "secretary") {
      whereSql = "1 = 1";
    } else {
      whereSql = "b.attendee_user_id = ?";
    }

    const includeNotesCount = scopeParam === "pastor";
    const notesSelectSql = includeNotesCount
      ? `(SELECT COUNT(*) FROM pastoral_office_notes n WHERE n.booking_id = b.id AND n.pastor_id = ?) AS notes_count`
      : `NULL AS notes_count`;

    if (includeNotesCount) {
      binds.push(actor.userId);
    }
    if (scopeParam === "pastor" || scopeParam === "mine") {
      binds.push(actor.userId);
    }

    const { results } = await deps.db
      .prepare(
        `SELECT
           b.id, b.slot_id, b.pastor_id, b.previous_booking_id, b.status,
           b.booked_by_user_id, b.booked_by_role, b.booked_on_behalf,
           b.attendee_kind, b.attendee_user_id, b.attendee_name, b.attendee_contact,
           b.reason_summary, b.cancelled_by_user_id, b.cancelled_at,
           b.cancellation_reason, b.completed_at, b.created_at, b.updated_at,
           pastor_profile.full_name AS pastor_name,
           author_profile.full_name AS booked_by_name,
           s.starts_at, s.ends_at, s.starts_at_ms, s.ends_at_ms,
           s.recife_date, s.recife_start_time, s.recife_end_time,
           s.timezone, s.modality, s.location_hint,
           successor.id AS next_booking_id,
           CASE WHEN ${pastorIsAttendantSql} THEN 1 ELSE 0 END AS pastor_is_active_attendant,
           ${notesSelectSql}
         FROM pastoral_office_bookings b
         JOIN pastoral_office_slots s ON s.id = b.slot_id
         JOIN profiles pastor_profile ON pastor_profile.id = b.pastor_id
         JOIN profiles author_profile ON author_profile.id = b.booked_by_user_id
         LEFT JOIN pastoral_office_bookings successor ON successor.previous_booking_id = b.id
         WHERE ${whereSql}
         ORDER BY s.starts_at_ms DESC, b.created_at DESC`,
      )
      .bind(...binds)
      .all<ListedBookingRow>();

    const items: PastoralOfficeBookingItem[] = results.map((row) => {
      const canChange =
        row.status === "confirmed" &&
        ((scopeParam === "pastor" && row.pastor_id === actor.userId) ||
          (scopeParam === "secretary" && actor.isSecretary && row.starts_at_ms > nowMs) ||
          (scopeParam === "mine" &&
            row.attendee_user_id === actor.userId &&
            isSelfChangeAllowed(row.starts_at_ms, cutoffHours, nowMs)));

      const canAccessNotes = scopeParam === "pastor" && row.pastor_id === actor.userId;

      return {
        id: row.id,
        slot_id: row.slot_id,
        pastor_id: row.pastor_id,
        pastor_name: row.pastor_name,
        starts_at: row.starts_at,
        ends_at: row.ends_at,
        recife_date: row.recife_date,
        recife_start_time: row.recife_start_time,
        recife_end_time: row.recife_end_time,
        timezone: "America/Recife",
        modality: row.modality,
        location_hint: row.location_hint,
        status: row.status,
        booked_by_user_id: row.booked_by_user_id,
        booked_by_name: row.booked_by_name,
        booked_by_role: row.booked_by_role,
        booked_on_behalf: Boolean(row.booked_on_behalf),
        attendee_kind: row.attendee_kind,
        attendee_user_id: row.attendee_user_id,
        attendee_name: row.attendee_name,
        attendee_contact: row.attendee_contact,
        reason_summary: row.reason_summary,
        cancelled_at: row.cancelled_at,
        cancellation_reason: row.cancellation_reason,
        completed_at: row.completed_at,
        created_at: row.created_at,
        previous_booking_id: row.previous_booking_id,
        next_booking_id: row.next_booking_id ?? null,
        self_change_until: computeSelfChangeUntilIso(row.starts_at_ms, cutoffHours),
        can_cancel: canChange,
        can_reschedule: canChange && Boolean(row.pastor_is_active_attendant),
        can_complete:
          scopeParam === "pastor" && row.pastor_id === actor.userId && row.status === "confirmed",
        can_access_notes: canAccessNotes,
        notes_count: canAccessNotes ? Number(row.notes_count ?? 0) : null,
      };
    });

    return jsonReply(items);
  }

  async function handleCreateBooking(request: Request): Promise<Response> {
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    const nowMs = getNow().getTime();
    const actor = await resolveLiveActor(nowMs);
    if (!actor) return unauthenticatedReply();

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) {
      return errorReply(parsed.status, "22023", "Corpo da requisição inválido.");
    }
    if (!parsed.value || typeof parsed.value !== "object") {
      return errorReply(400, "22023", "Dados do agendamento inválidos.");
    }

    const body = parsed.value as Record<string, unknown>;
    const mode = body.mode === "on_behalf" ? "on_behalf" : body.mode === "self" ? "self" : null;
    if (!mode) {
      return errorReply(400, "22023", "Modo de agendamento inválido.");
    }

    const slotId = typeof body.slotId === "string" ? body.slotId.trim() : "";
    if (!isValidUuid(slotId)) {
      return errorReply(400, "22023", "Identificador de vaga inválido.");
    }

    const cleanReason = cleanOptionalText(body.reasonSummary);
    const cleanContact = cleanOptionalText(body.attendeeContact);

    if (cleanReason !== null && cleanReason.length > 300) {
      return errorReply(400, "22023", "O motivo resumido deve ter no máximo 300 caracteres.");
    }
    if (cleanContact !== null && (cleanContact.length < 3 || cleanContact.length > 120)) {
      return errorReply(400, "22023", "O contato deve ter entre 3 e 120 caracteres.");
    }

    let attendeeKind: PastoralOfficeAttendeeKind = "account";
    let attendeeUserId: string | null = actor.userId;
    let attendeeName = normalizeDisplayName(actor.fullName);

    if (mode === "on_behalf") {
      if (body.attendeeKind !== "account" && body.attendeeKind !== "external") {
        return errorReply(400, "22023", "Tipo de pessoa atendida inválido.");
      }
      attendeeKind = body.attendeeKind;

      if (attendeeKind === "account") {
        const rawTargetId =
          typeof body.attendeeUserId === "string" ? body.attendeeUserId.trim() : "";
        if (!isValidUuid(rawTargetId)) {
          return errorReply(400, "22023", "Selecione a conta do portal para o agendamento.");
        }
        attendeeUserId = rawTargetId;
      } else {
        if (
          body.attendeeUserId !== null &&
          body.attendeeUserId !== undefined &&
          body.attendeeUserId !== ""
        ) {
          return errorReply(400, "22023", "Agendamento externo não deve informar conta vinculada.");
        }
        const rawExternalName =
          typeof body.attendeeName === "string" ? body.attendeeName.trim() : "";
        if (rawExternalName.length < 2 || rawExternalName.length > 120) {
          return errorReply(
            400,
            "22023",
            "Informe o nome completo da pessoa (entre 2 e 120 caracteres).",
          );
        }
        attendeeUserId = null;
        attendeeName = rawExternalName;
      }
    }

    const slot = await deps.db
      .prepare(
        `SELECT id, pastor_id, starts_at, ends_at, starts_at_ms, ends_at_ms,
                recife_date, recife_start_time, recife_end_time,
                timezone, modality, location_hint, status
         FROM pastoral_office_slots
         WHERE id = ?`,
      )
      .bind(slotId)
      .first<SlotRow>();

    if (!slot) {
      return errorReply(404, "P0002", "Vaga não encontrada.");
    }

    const ownsAgenda = actor.isAttendant && slot.pastor_id === actor.userId;
    if (mode === "self") {
      if (slot.pastor_id === actor.userId) {
        return errorReply(
          400,
          "22023",
          "Para suas próprias vagas, utilize o agendamento em nome de outra pessoa.",
        );
      }
    } else {
      if (!actor.isSecretary && !ownsAgenda) {
        return errorReply(
          403,
          "42501",
          "Somente a secretaria ou o atendente responsável podem agendar em nome de outra pessoa.",
        );
      }
    }

    if (slot.status !== "open") {
      return errorReply(409, "23505", "Esta vaga já foi reservada ou não está mais disponível.");
    }
    if (slot.starts_at_ms <= nowMs) {
      return errorReply(400, "22023", "Este horário já passou e não aceita mais agendamentos.");
    }
    if (!(await isActiveGlobalAttendant(slot.pastor_id))) {
      return errorReply(400, "22023", "Esta vaga não está mais disponível.");
    }

    if (mode === "on_behalf" && attendeeKind === "account" && attendeeUserId) {
      if (attendeeUserId === slot.pastor_id) {
        return errorReply(
          400,
          "22023",
          "O atendente responsável não pode ser agendado como atendido em sua própria vaga.",
        );
      }
      const targetProfile = await deps.db
        .prepare(
          `SELECT p.id, p.full_name
           FROM users u
           JOIN profiles p ON p.id = u.id
           WHERE u.id = ?
             AND u.active = 1
             AND u.email_verified_at IS NOT NULL
             AND p.active = 1
           LIMIT 1`,
        )
        .bind(attendeeUserId)
        .first<{ id: string; full_name: string }>();
      if (!targetProfile) {
        return errorReply(400, "22023", "Conta do portal não encontrada ou inativa.");
      }
      attendeeName = normalizeDisplayName(targetProfile.full_name);
    }

    await deps.beforeCommit?.("book");

    const commitNow = getNow();
    const commitNowMs = commitNow.getTime();
    const commitNowIso = commitNow.toISOString();
    const bookingId = crypto.randomUUID();
    const bookedByRole: PastoralOfficeBookedByRole =
      mode === "self" ? "self" : !ownsAgenda ? "secretary" : actor.isPastor ? "pastor" : "elder";

    const slotPastorAttendantSql = activeGlobalRoleExistsSql(
      "pastoral_office_slots.pastor_id",
      "ur.role IN ('pastor', 'elder')",
    );
    const actorSecretarySql = activeGlobalRoleExistsSql("?", "ur.role = 'secretary'");
    const actorAttendantSql = activeGlobalRoleExistsSql("?", "ur.role IN ('pastor', 'elder')");
    const actorPastorSql = activeGlobalRoleExistsSql("?", "ur.role = 'pastor'");

    const modeConditionSql =
      mode === "self"
        ? `AND pastor_id <> ?`
        : `AND (${actorSecretarySql} OR (pastor_id = ? AND ${actorAttendantSql}))`;
    const modeConditionBinds: unknown[] =
      mode === "self" ? [actor.userId] : [actor.userId, actor.userId, actor.userId];

    const attendeeConditionSql =
      mode === "on_behalf" && attendeeKind === "account"
        ? `AND ? <> pastor_id AND ${ACTIVE_ACCOUNT_EXISTS_SQL}`
        : "";
    const attendeeConditionBinds: unknown[] =
      mode === "on_behalf" && attendeeKind === "account" ? [attendeeUserId, attendeeUserId] : [];

    const roleSelectExpr =
      mode === "self"
        ? `'self'`
        : `CASE WHEN s.pastor_id <> ? THEN 'secretary' WHEN ${actorPastorSql} THEN 'pastor' ELSE 'elder' END`;
    const roleSelectBinds: unknown[] = mode === "self" ? [] : [actor.userId, actor.userId];

    const notifText = `Horário reservado em ${formatRecifeNotificationSlot(
      slot.recife_date,
      slot.recife_start_time,
      slot.recife_end_time,
    )} (horário de Recife).`;

    try {
      const results = await deps.db.batch([
        deps.db
          .prepare(
            `UPDATE pastoral_office_slots
             SET status = 'booked', updated_at = ?
             WHERE id = ?
               AND status = 'open'
               AND starts_at_ms > ${effectiveTimeSql}
               AND ${liveSessionSql}
               AND ${slotPastorAttendantSql}
               ${modeConditionSql}
               ${attendeeConditionSql}`,
          )
          .bind(
            commitNowIso,
            slot.id,
            commitNowMs,
            actor.session.tokenHash,
            actor.userId,
            commitNowMs,
            ...modeConditionBinds,
            ...attendeeConditionBinds,
          ),
        deps.db
          .prepare(
            `INSERT INTO pastoral_office_bookings (
               id, slot_id, pastor_id, status, booked_by_user_id, booked_by_role,
               booked_on_behalf, attendee_kind, attendee_user_id, attendee_name,
               attendee_contact, reason_summary, created_at, updated_at
             )
             SELECT
               ?, s.id, s.pastor_id, 'confirmed', ?, ${roleSelectExpr},
               ?, ?, ?, ?, ?, ?, ?, ?
             FROM pastoral_office_slots s
             WHERE s.id = ?
               AND changes() = 1`,
          )
          .bind(
            bookingId,
            actor.userId,
            ...roleSelectBinds,
            mode === "on_behalf" ? 1 : 0,
            attendeeKind,
            attendeeUserId,
            attendeeName,
            cleanContact,
            cleanReason,
            commitNowIso,
            commitNowIso,
            slot.id,
          ),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             SELECT
               ?,
               'pastoral_office.booking_created',
               'pastoral_office_booking',
               b.id,
               json_object(
                 'slot_id', b.slot_id,
                 'booked_by_role', b.booked_by_role,
                 'booked_on_behalf', CASE WHEN b.booked_on_behalf = 1 THEN json('true') ELSE json('false') END,
                 'attendee_kind', b.attendee_kind
               )
             FROM pastoral_office_bookings b
             WHERE b.id = ?
               AND changes() = 1`,
          )
          .bind(actor.userId, bookingId),
        deps.db
          .prepare(
            `WITH gate AS (SELECT changes() AS ok),
                  recipients(id, user_id, title) AS (
                    VALUES
                      (?, ?, 'Novo agendamento de gabinete pastoral'),
                      (?, ?, 'Gabinete pastoral agendado para você')
                  )
             INSERT INTO notifications (id, user_id, title, body, target_path, event_type)
             SELECT r.id, r.user_id, r.title, ?,
                    CASE WHEN r.user_id = ? THEN '/dashboard/gabinete?aba=pastor' ELSE '/dashboard/gabinete?aba=meus' END,
                    'pastoral_office.booking_created'
             FROM recipients r
             JOIN gate ON gate.ok = 1
             WHERE r.user_id IS NOT NULL
               AND r.user_id <> ?`,
          )
          .bind(
            crypto.randomUUID(),
            slot.pastor_id,
            crypto.randomUUID(),
            mode === "on_behalf" ? attendeeUserId : null,
            notifText,
            slot.pastor_id,
            actor.userId,
          ),
      ]);

      if ((results[0]?.meta.changes ?? 0) === 1 && (results[1]?.meta.changes ?? 0) === 1) {
        const persisted = await deps.db
          .prepare("SELECT booked_by_role FROM pastoral_office_bookings WHERE id = ?")
          .bind(bookingId)
          .first<{ booked_by_role: PastoralOfficeBookedByRole }>();

        return jsonReply(
          {
            id: bookingId,
            slot_id: slot.id,
            pastor_id: slot.pastor_id,
            status: "confirmed",
            booked_by_role: persisted?.booked_by_role ?? bookedByRole,
            booked_on_behalf: mode === "on_behalf",
            attendee_kind: attendeeKind,
            attendee_user_id: attendeeUserId,
            attendee_name: attendeeName,
            attendee_contact: cleanContact,
            starts_at: slot.starts_at,
            ends_at: slot.ends_at,
            recife_date: slot.recife_date,
            recife_start_time: slot.recife_start_time,
            recife_end_time: slot.recife_end_time,
          },
          201,
        );
      }
    } catch (error) {
      const msg = errorMessageOf(error);
      if (/UNIQUE constraint failed/i.test(msg)) {
        return errorReply(409, "23505", "Esta vaga já foi reservada ou não está mais disponível.");
      }
      throw error;
    }

    // Reavalia causa exata da rejeição atômica após corrida ou revogação.
    const refreshedNowMs = getNow().getTime();
    const refreshedActor = await resolveLiveActor(refreshedNowMs);
    if (!refreshedActor) return unauthenticatedReply();

    const freshSlot = await deps.db
      .prepare("SELECT id, pastor_id, status, starts_at_ms FROM pastoral_office_slots WHERE id = ?")
      .bind(slotId)
      .first<{
        id: string;
        pastor_id: string;
        status: PastoralOfficeSlotStatus;
        starts_at_ms: number;
      }>();

    if (!freshSlot) return errorReply(404, "P0002", "Vaga não encontrada.");
    if (mode === "on_behalf") {
      const stillOwns = refreshedActor.isAttendant && freshSlot.pastor_id === refreshedActor.userId;
      if (!refreshedActor.isSecretary && !stillOwns) {
        return errorReply(
          403,
          "42501",
          "Somente a secretaria ou o atendente responsável podem agendar em nome de outra pessoa.",
        );
      }
    }
    if (freshSlot.status !== "open") {
      return errorReply(409, "23505", "Esta vaga já foi reservada ou não está mais disponível.");
    }
    if (freshSlot.starts_at_ms <= refreshedNowMs) {
      return errorReply(400, "22023", "Este horário já passou e não aceita mais agendamentos.");
    }
    if (!(await isActiveGlobalAttendant(freshSlot.pastor_id))) {
      return errorReply(400, "22023", "Esta vaga não está mais disponível.");
    }
    return errorReply(400, "22023", "Conta do portal não encontrada ou inativa.");
  }

  async function handleBookingsCollection(request: Request): Promise<Response> {
    if (request.method === "GET") {
      const nowMs = getNow().getTime();
      const actor = await resolveLiveActor(nowMs);
      if (!actor) return unauthenticatedReply();
      return handleListBookings(request, actor, nowMs);
    }

    if (request.method === "POST") {
      return handleCreateBooking(request);
    }

    return methodNotAllowed(["GET", "POST"]);
  }

  async function handleCompleteBooking(actor: ActorState, bookingId: string): Promise<Response> {
    if (!actor.isAttendant) {
      return errorReply(
        403,
        "42501",
        "Somente o atendente responsável pode concluir este atendimento.",
      );
    }

    await deps.beforeCommit?.("completeBooking");

    const commitNow = getNow();
    const commitNowMs = commitNow.getTime();
    const commitNowIso = commitNow.toISOString();
    const attendantCheckSql = activeGlobalRoleExistsSql("?", "ur.role IN ('pastor', 'elder')");

    const results = await deps.db.batch([
      deps.db
        .prepare(
          `UPDATE pastoral_office_bookings
           SET status = 'completed', completed_at = ?, updated_at = ?
           WHERE id = ?
             AND pastor_id = ?
             AND status = 'confirmed'
             AND ${liveSessionSql}
             AND ${attendantCheckSql}`,
        )
        .bind(
          commitNowIso,
          commitNowIso,
          bookingId,
          actor.userId,
          actor.session.tokenHash,
          actor.userId,
          commitNowMs,
          actor.userId,
        ),
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           SELECT ?, 'pastoral_office.booking_completed', 'pastoral_office_booking', b.id, json_object('slot_id', b.slot_id)
           FROM pastoral_office_bookings b
           WHERE b.id = ?
             AND changes() = 1`,
        )
        .bind(actor.userId, bookingId),
    ]);

    if ((results[0]?.meta.changes ?? 0) === 1) {
      return jsonReply({ id: bookingId, status: "completed" });
    }

    const refreshed = await resolveLiveActor(getNow().getTime());
    if (!refreshed) return unauthenticatedReply();
    if (!refreshed.isAttendant) {
      return errorReply(
        403,
        "42501",
        "Somente o atendente responsável pode concluir este atendimento.",
      );
    }

    const booking = await deps.db
      .prepare("SELECT id, pastor_id, status FROM pastoral_office_bookings WHERE id = ?")
      .bind(bookingId)
      .first<{ id: string; pastor_id: string; status: PastoralOfficeBookingStatus }>();

    if (!booking || booking.pastor_id !== refreshed.userId) {
      return errorReply(
        403,
        "42501",
        "Agendamento não encontrado ou restrito ao atendente responsável.",
      );
    }
    return errorReply(
      400,
      "22023",
      "Somente agendamentos confirmados podem ser marcados como concluídos.",
    );
  }

  async function handleChangeBooking(
    actor: ActorState,
    bookingId: string,
    body: Record<string, unknown>,
  ): Promise<Response> {
    const rawTarget = body.targetSlotId;
    const targetSlotId =
      rawTarget === null || rawTarget === undefined || rawTarget === ""
        ? null
        : typeof rawTarget === "string"
          ? rawTarget.trim()
          : "__invalid__";
    const blockSource = body.blockSource;
    const cleanReason = cleanOptionalText(body.reason);

    if (typeof blockSource !== "boolean" || (cleanReason !== null && cleanReason.length > 300)) {
      return errorReply(
        400,
        "22023",
        "Informe uma decisão válida e um motivo de até 300 caracteres.",
      );
    }
    if (targetSlotId !== null && !isValidUuid(targetSlotId)) {
      return errorReply(400, "22023", "Escolha uma vaga válida para a remarcação.");
    }

    const booking = await deps.db
      .prepare(
        `SELECT id, slot_id, pastor_id, previous_booking_id, status,
                booked_by_user_id, booked_by_role, booked_on_behalf,
                attendee_kind, attendee_user_id, attendee_name, attendee_contact,
                reason_summary, cancelled_by_user_id, cancelled_at,
                cancellation_reason, completed_at, created_at, updated_at
         FROM pastoral_office_bookings
         WHERE id = ?`,
      )
      .bind(bookingId)
      .first<BookingRow>();

    if (!booking) {
      return errorReply(404, "P0002", "Agendamento não encontrado.");
    }

    const ownsAgenda = actor.isAttendant && booking.pastor_id === actor.userId;
    if (
      (blockSource && !ownsAgenda) ||
      (!ownsAgenda && !actor.isSecretary && booking.attendee_user_id !== actor.userId)
    ) {
      return errorReply(403, "42501", "Sem permissão para alterar este agendamento.");
    }
    if (booking.status !== "confirmed") {
      return errorReply(400, "22023", "Somente agendamentos confirmados podem ser alterados.");
    }
    if (targetSlotId !== null && targetSlotId === booking.slot_id) {
      return errorReply(400, "22023", "Escolha outra vaga para a remarcação.");
    }

    const source = await deps.db
      .prepare(
        `SELECT id, pastor_id, starts_at, ends_at, starts_at_ms, ends_at_ms,
                recife_date, recife_start_time, recife_end_time,
                timezone, modality, location_hint, status
         FROM pastoral_office_slots
         WHERE id = ?`,
      )
      .bind(booking.slot_id)
      .first<SlotRow>();

    if (!source || source.status !== "booked") {
      return errorReply(400, "22023", "A vaga de origem não está reservada.");
    }

    let target: SlotRow | null = null;
    if (targetSlotId !== null) {
      target = await deps.db
        .prepare(
          `SELECT id, pastor_id, starts_at, ends_at, starts_at_ms, ends_at_ms,
                  recife_date, recife_start_time, recife_end_time,
                  timezone, modality, location_hint, status
           FROM pastoral_office_slots
           WHERE id = ? AND pastor_id = ?`,
        )
        .bind(targetSlotId, booking.pastor_id)
        .first<SlotRow>();

      if (!target) {
        return errorReply(400, "22023", "Escolha uma vaga da mesma agenda ativa.");
      }
      if (target.status !== "open") {
        return errorReply(409, "23505", "A vaga escolhida não está mais disponível.");
      }
    }

    await deps.beforeCommit?.("change");

    const commitNow = getNow();
    const commitNowMs = commitNow.getTime();
    const commitNowIso = commitNow.toISOString();
    const newBookingId = targetSlotId !== null ? crypto.randomUUID() : null;
    const reopened = !blockSource && source.starts_at_ms > commitNowMs;

    const actorAttendantSql = activeGlobalRoleExistsSql("?", "ur.role IN ('pastor', 'elder')");
    const actorSecretarySql = activeGlobalRoleExistsSql("?", "ur.role = 'secretary'");
    const bookingPastorAttendantSql = activeGlobalRoleExistsSql(
      "pastoral_office_bookings.pastor_id",
      "ur.role IN ('pastor', 'elder')",
    );

    const ownsAgendaSql = `(pastoral_office_bookings.pastor_id = ? AND ${actorAttendantSql})`;
    const secretaryCanChangeSql = `(${actorSecretarySql} AND EXISTS (
      SELECT 1 FROM pastoral_office_slots src
      WHERE src.id = pastoral_office_bookings.slot_id AND src.starts_at_ms > ${effectiveTimeSql}
    ))`;
    const attendeeCanChangeSql = `(NOT ${actorSecretarySql} AND pastoral_office_bookings.attendee_user_id = ? AND EXISTS (
      SELECT 1 FROM pastoral_office_slots src
      WHERE src.id = pastoral_office_bookings.slot_id
        AND (src.starts_at_ms - ${effectiveTimeSql}) >= (
          SELECT cutoff_hours * ${MS_PER_HOUR}
          FROM pastoral_office_policy
          WHERE singleton = 1
        )
    ))`;

    const permissionSql = blockSource
      ? ownsAgendaSql
      : `(${ownsAgendaSql} OR ${secretaryCanChangeSql} OR ${attendeeCanChangeSql})`;
    const permissionBinds: unknown[] = blockSource
      ? [actor.userId, actor.userId]
      : [
          actor.userId,
          actor.userId,
          actor.userId,
          commitNowMs,
          actor.userId,
          actor.userId,
          commitNowMs,
        ];

    const targetGuardSql =
      targetSlotId !== null
        ? `AND ${bookingPastorAttendantSql}
           AND EXISTS (
             SELECT 1
             FROM pastoral_office_slots tgt
             WHERE tgt.id = ?
               AND tgt.pastor_id = pastoral_office_bookings.pastor_id
               AND tgt.id <> pastoral_office_bookings.slot_id
               AND tgt.status = 'open'
               AND tgt.starts_at_ms > ${effectiveTimeSql}
           )`
        : "";
    const targetGuardBinds: unknown[] = targetSlotId !== null ? [targetSlotId, commitNowMs] : [];

    const sourceFormatted = formatRecifeNotificationSlot(
      source.recife_date,
      source.recife_start_time,
      source.recife_end_time,
    );
    const eventType =
      target !== null ? "pastoral_office.booking_rescheduled" : "pastoral_office.booking_cancelled";
    const notifTitle =
      target !== null ? "Agendamento de gabinete remarcado" : "Agendamento de gabinete cancelado";
    const notifBody =
      target !== null
        ? `O horário de ${sourceFormatted} foi remarcado para ${formatRecifeNotificationSlot(
            target.recife_date,
            target.recife_start_time,
            target.recife_end_time,
          )} (horário de Recife).`
        : `O horário de ${sourceFormatted} (horário de Recife) foi cancelado.`;

    const auditMetadata: Record<string, unknown> = {
      slot_id: source.id,
      slot_reopened: reopened,
      slot_blocked: blockSource,
    };
    if (targetSlotId !== null && newBookingId !== null) {
      auditMetadata.target_slot_id = targetSlotId;
      auditMetadata.new_booking_id = newBookingId;
    }

    const statements: D1PreparedStatement[] = [
      deps.db
        .prepare(
          `UPDATE pastoral_office_bookings
           SET status = 'cancelled',
               cancelled_by_user_id = ?,
               cancelled_at = ?,
               cancellation_reason = ?,
               updated_at = ?
           WHERE id = ?
             AND status = 'confirmed'
             AND ${liveSessionSql}
             AND EXISTS (
               SELECT 1 FROM pastoral_office_slots src
               WHERE src.id = pastoral_office_bookings.slot_id
                 AND src.status = 'booked'
             )
             AND ${permissionSql}
             ${targetGuardSql}`,
        )
        .bind(
          actor.userId,
          commitNowIso,
          cleanReason,
          commitNowIso,
          booking.id,
          actor.session.tokenHash,
          actor.userId,
          commitNowMs,
          ...permissionBinds,
          ...targetGuardBinds,
        ),
      deps.db
        .prepare(
          `UPDATE pastoral_office_slots
           SET status = CASE WHEN ? = 0 AND starts_at_ms > ? THEN 'open' ELSE 'cancelled' END,
               updated_at = ?
           WHERE id = ?
             AND status = 'booked'
             AND changes() = 1`,
        )
        .bind(blockSource ? 1 : 0, commitNowMs, commitNowIso, source.id),
    ];

    if (targetSlotId !== null && newBookingId !== null) {
      statements.push(
        deps.db
          .prepare(
            `UPDATE pastoral_office_slots
             SET status = 'booked', updated_at = ?
             WHERE id = ?
               AND pastor_id = ?
               AND status = 'open'
               AND changes() = 1`,
          )
          .bind(commitNowIso, targetSlotId, booking.pastor_id),
        deps.db
          .prepare(
            `INSERT INTO pastoral_office_bookings (
               id, slot_id, pastor_id, previous_booking_id, status,
               booked_by_user_id, booked_by_role, booked_on_behalf,
               attendee_kind, attendee_user_id, attendee_name, attendee_contact,
               reason_summary, created_at, updated_at
             )
             SELECT
               ?, ?, b.pastor_id, b.id, 'confirmed',
               b.booked_by_user_id, b.booked_by_role, b.booked_on_behalf,
               b.attendee_kind, b.attendee_user_id, b.attendee_name, b.attendee_contact,
               b.reason_summary, ?, ?
             FROM pastoral_office_bookings b
             WHERE b.id = ?
               AND changes() = 1`,
          )
          .bind(newBookingId, targetSlotId, commitNowIso, commitNowIso, booking.id),
      );
    }

    statements.push(
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           SELECT ?, ?, 'pastoral_office_booking', ?, ?
           WHERE changes() = 1`,
        )
        .bind(actor.userId, eventType, booking.id, JSON.stringify(auditMetadata)),
      deps.db
        .prepare(
          `WITH gate AS (SELECT changes() AS ok),
                recipients(id, user_id) AS (
                  VALUES (?, ?), (?, ?)
                )
           INSERT INTO notifications (id, user_id, title, body, target_path, event_type)
           SELECT r.id, r.user_id, ?, ?,
                  CASE WHEN r.user_id = ? THEN '/dashboard/gabinete?aba=pastor' ELSE '/dashboard/gabinete?aba=meus' END, ?
           FROM recipients r
           JOIN gate ON gate.ok = 1
           WHERE r.user_id IS NOT NULL
             AND r.user_id <> ?`,
        )
        .bind(
          crypto.randomUUID(),
          booking.pastor_id,
          crypto.randomUUID(),
          booking.attendee_user_id,
          notifTitle,
          notifBody,
          booking.pastor_id,
          eventType,
          actor.userId,
        ),
    );

    try {
      const results = await deps.db.batch(statements);
      const updatedBooking = (results[0]?.meta.changes ?? 0) === 1;
      const insertedReschedule =
        targetSlotId === null ? true : (results[3]?.meta.changes ?? 0) === 1;

      if (updatedBooking && insertedReschedule) {
        return jsonReply({
          id: booking.id,
          new_booking_id: newBookingId,
          status: "cancelled",
          slot_reopened: reopened,
        });
      }
    } catch (error) {
      const msg = errorMessageOf(error);
      if (/UNIQUE constraint failed/i.test(msg)) {
        return errorReply(409, "23505", "A vaga escolhida não está mais disponível.");
      }
      throw error;
    }

    // Reavalia a causa exata após corrida, expiração de prazo, mudança de política ou revogação.
    const refreshedNowMs = getNow().getTime();
    const refreshedActor = await resolveLiveActor(refreshedNowMs);
    if (!refreshedActor) return unauthenticatedReply();

    const freshBooking = await deps.db
      .prepare(
        "SELECT id, slot_id, pastor_id, status, attendee_user_id FROM pastoral_office_bookings WHERE id = ?",
      )
      .bind(bookingId)
      .first<{
        id: string;
        slot_id: string;
        pastor_id: string;
        status: PastoralOfficeBookingStatus;
        attendee_user_id: string | null;
      }>();

    if (!freshBooking) return errorReply(404, "P0002", "Agendamento não encontrado.");

    const stillOwnsAgenda =
      refreshedActor.isAttendant && freshBooking.pastor_id === refreshedActor.userId;
    if (
      (blockSource && !stillOwnsAgenda) ||
      (!stillOwnsAgenda &&
        !refreshedActor.isSecretary &&
        freshBooking.attendee_user_id !== refreshedActor.userId)
    ) {
      return errorReply(403, "42501", "Sem permissão para alterar este agendamento.");
    }
    if (freshBooking.status !== "confirmed") {
      return errorReply(400, "22023", "Somente agendamentos confirmados podem ser alterados.");
    }

    const freshSource = await deps.db
      .prepare("SELECT status, starts_at_ms FROM pastoral_office_slots WHERE id = ?")
      .bind(freshBooking.slot_id)
      .first<{ status: PastoralOfficeSlotStatus; starts_at_ms: number }>();

    if (!freshSource || freshSource.status !== "booked") {
      return errorReply(400, "22023", "A vaga de origem não está reservada.");
    }

    if (targetSlotId !== null) {
      if (!(await isActiveGlobalAttendant(freshBooking.pastor_id))) {
        return errorReply(400, "22023", "Escolha uma vaga da mesma agenda ativa.");
      }
      const freshTarget = await deps.db
        .prepare("SELECT pastor_id, status, starts_at_ms FROM pastoral_office_slots WHERE id = ?")
        .bind(targetSlotId)
        .first<{ pastor_id: string; status: PastoralOfficeSlotStatus; starts_at_ms: number }>();
      if (!freshTarget || freshTarget.pastor_id !== freshBooking.pastor_id) {
        return errorReply(400, "22023", "Escolha uma vaga da mesma agenda ativa.");
      }
      if (freshTarget.status !== "open") {
        return errorReply(409, "23505", "A vaga escolhida não está mais disponível.");
      }
      if (freshTarget.starts_at_ms <= refreshedNowMs) {
        return errorReply(400, "22023", "Escolha uma vaga futura para a remarcação.");
      }
    }

    if (!stillOwnsAgenda) {
      if (refreshedActor.isSecretary && freshSource.starts_at_ms <= refreshedNowMs) {
        return errorReply(400, "22023", "Não é possível alterar um horário que já começou.");
      }
      const freshCutoff = await readPolicyCutoffHours();
      if (
        !refreshedActor.isSecretary &&
        !isSelfChangeAllowed(freshSource.starts_at_ms, freshCutoff, refreshedNowMs)
      ) {
        return errorReply(
          400,
          "22023",
          "O prazo para alterar seu agendamento terminou. Procure a secretaria ou o atendente.",
        );
      }
    }

    return errorReply(409, "23505", "Não foi possível alterar o agendamento. Atualize a agenda.");
  }

  async function handleBookingItem(request: Request, bookingId: string): Promise<Response> {
    if (request.method !== "PATCH") return methodNotAllowed(["PATCH"]);
    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    if (!isValidUuid(bookingId)) {
      return errorReply(400, "22023", "Identificador de agendamento inválido.");
    }

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) {
      return errorReply(parsed.status, "22023", "Corpo da requisição inválido.");
    }
    if (!parsed.value || typeof parsed.value !== "object") {
      return errorReply(400, "22023", "Ação de agendamento inválida.");
    }

    const body = parsed.value as Record<string, unknown>;
    if (body.action === "complete") {
      return handleCompleteBooking(actor, bookingId);
    }
    if (body.action === "change") {
      return handleChangeBooking(actor, bookingId, body);
    }

    return errorReply(400, "22023", "Ação de agendamento inválida.");
  }

  async function handleBookingNotes(request: Request, bookingId: string): Promise<Response> {
    if (request.method !== "GET" && request.method !== "POST") {
      return methodNotAllowed(["GET", "POST"]);
    }
    if (request.method === "POST") {
      const originErr = ensureSameOriginOrReply(request);
      if (originErr) return originErr;
    }

    if (!isValidUuid(bookingId)) {
      return errorReply(400, "22023", "Identificador de agendamento inválido.");
    }

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();

    if (!actor.isAttendant) {
      return errorReply(
        403,
        "42501",
        "Anotações confidenciais são restritas ao atendente responsável.",
      );
    }

    const booking = await deps.db
      .prepare("SELECT id, pastor_id FROM pastoral_office_bookings WHERE id = ?")
      .bind(bookingId)
      .first<{ id: string; pastor_id: string }>();

    if (!booking || booking.pastor_id !== actor.userId) {
      return errorReply(
        403,
        "42501",
        "Anotações confidenciais são restritas ao atendente responsável.",
      );
    }

    if (request.method === "GET") {
      const { results } = await deps.db
        .prepare(
          `SELECT id, booking_id, content, created_at, updated_at
           FROM pastoral_office_notes
           WHERE booking_id = ?
             AND pastor_id = ?
           ORDER BY created_at DESC`,
        )
        .bind(booking.id, actor.userId)
        .all<PastoralOfficeNote>();

      return jsonReply(results);
    }

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) {
      return errorReply(parsed.status, "22023", "Corpo da requisição inválido.");
    }
    if (!parsed.value || typeof parsed.value !== "object") {
      return errorReply(400, "22023", "Conteúdo da anotação inválido.");
    }

    const body = parsed.value as Record<string, unknown>;
    const cleanContent = typeof body.content === "string" ? body.content.trim() : "";
    const rawNoteId = body.noteId;
    const noteId =
      rawNoteId === null || rawNoteId === undefined || rawNoteId === ""
        ? null
        : typeof rawNoteId === "string"
          ? rawNoteId.trim()
          : "__invalid__";

    if (cleanContent.length < 1 || cleanContent.length > 4000) {
      return errorReply(
        400,
        "22023",
        "A anotação confidencial deve ter entre 1 e 4000 caracteres.",
      );
    }
    if (noteId !== null && !isValidUuid(noteId)) {
      return errorReply(400, "22023", "Identificador de anotação inválido.");
    }

    await deps.beforeCommit?.("saveNote");

    const commitNow = getNow();
    const commitNowMs = commitNow.getTime();
    const commitNowIso = commitNow.toISOString();
    const attendantCheckSql = activeGlobalRoleExistsSql("?", "ur.role IN ('pastor', 'elder')");

    if (noteId === null) {
      const newNoteId = crypto.randomUUID();
      const results = await deps.db.batch([
        deps.db
          .prepare(
            `INSERT INTO pastoral_office_notes (id, booking_id, pastor_id, content, created_at, updated_at)
             SELECT ?, b.id, b.pastor_id, ?, ?, ?
             FROM pastoral_office_bookings b
             WHERE b.id = ?
               AND b.pastor_id = ?
               AND ${liveSessionSql}
               AND ${attendantCheckSql}`,
          )
          .bind(
            newNoteId,
            cleanContent,
            commitNowIso,
            commitNowIso,
            booking.id,
            actor.userId,
            actor.session.tokenHash,
            actor.userId,
            commitNowMs,
            actor.userId,
          ),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             SELECT ?, 'pastoral_office.note_saved', 'pastoral_office_note', ?, ?
             WHERE changes() = 1`,
          )
          .bind(actor.userId, newNoteId, JSON.stringify({ booking_id: booking.id })),
      ]);

      if ((results[0]?.meta.changes ?? 0) === 1) {
        return jsonReply(
          {
            id: newNoteId,
            booking_id: booking.id,
            content: cleanContent,
            created_at: commitNowIso,
            updated_at: commitNowIso,
          } satisfies PastoralOfficeNote,
          201,
        );
      }
    } else {
      const results = await deps.db.batch([
        deps.db
          .prepare(
            `UPDATE pastoral_office_notes
             SET content = ?, updated_at = ?
             WHERE id = ?
               AND booking_id = ?
               AND pastor_id = ?
               AND ${liveSessionSql}
               AND ${attendantCheckSql}`,
          )
          .bind(
            cleanContent,
            commitNowIso,
            noteId,
            booking.id,
            actor.userId,
            actor.session.tokenHash,
            actor.userId,
            commitNowMs,
            actor.userId,
          ),
        deps.db
          .prepare(
            `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
             SELECT ?, 'pastoral_office.note_saved', 'pastoral_office_note', ?, ?
             WHERE changes() = 1`,
          )
          .bind(actor.userId, noteId, JSON.stringify({ booking_id: booking.id })),
      ]);

      if ((results[0]?.meta.changes ?? 0) === 1) {
        const updated = await deps.db
          .prepare(
            "SELECT id, booking_id, content, created_at, updated_at FROM pastoral_office_notes WHERE id = ?",
          )
          .bind(noteId)
          .first<PastoralOfficeNote>();
        if (updated) return jsonReply(updated);
      }
    }

    const refreshed = await resolveLiveActor(getNow().getTime());
    if (!refreshed) return unauthenticatedReply();
    return errorReply(
      403,
      "42501",
      noteId
        ? "Anotação confidencial não encontrada ou sem permissão."
        : "Anotações confidenciais são restritas ao atendente responsável.",
    );
  }

  async function handleAccountsSearch(request: Request): Promise<Response> {
    if (request.method !== "GET") return methodNotAllowed(["GET"]);

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();

    if (!actor.isSecretary && !actor.isAttendant) {
      return errorReply(
        403,
        "42501",
        "Somente a secretaria ou um atendente podem localizar contas para agendamento em nome de terceiros.",
      );
    }

    const url = new URL(request.url);
    const term = (url.searchParams.get("q") ?? "").trim();
    if (term.length < 2) {
      return jsonReply([] satisfies PortalAccountSuggestion[]);
    }

    const pattern = `%${escapeLikePattern(term)}%`;
    const { results } = await deps.db
      .prepare(
        `SELECT p.id, p.full_name
         FROM profiles p
         JOIN users u ON u.id = p.id
         WHERE p.active = 1
           AND u.active = 1
           AND u.email_verified_at IS NOT NULL
           AND LOWER(p.full_name) LIKE LOWER(?) ESCAPE '\\'
         ORDER BY p.full_name ASC
         LIMIT 10`,
      )
      .bind(pattern)
      .all<PortalAccountSuggestion>();

    return jsonReply(results);
  }

  async function handlePolicy(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "PUT") {
      return methodNotAllowed(["GET", "PUT"]);
    }

    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();

    if (request.method === "GET") {
      const cutoffHours = await readPolicyCutoffHours();
      return jsonReply({ cutoff_hours: cutoffHours });
    }

    const originErr = ensureSameOriginOrReply(request);
    if (originErr) return originErr;

    if (!actor.isAdmin) {
      return errorReply(403, "42501", "Somente a administração pode alterar o prazo do gabinete.");
    }

    const parsed = await readBoundedJson(request);
    if (!parsed.ok) {
      return errorReply(parsed.status, "22023", "Corpo da requisição inválido.");
    }
    if (!parsed.value || typeof parsed.value !== "object") {
      return errorReply(400, "22023", "Informe o prazo em horas.");
    }

    const rawHours = (parsed.value as Record<string, unknown>).cutoffHours;
    if (typeof rawHours !== "number" || !Number.isSafeInteger(rawHours) || rawHours < 0) {
      return errorReply(
        400,
        "22023",
        "O prazo deve ser um número inteiro de horas a partir de zero.",
      );
    }
    if (rawHours > MAX_POLICY_CUTOFF_HOURS) {
      return errorReply(400, "22023", "O prazo excede o intervalo de datas suportado.");
    }

    await deps.beforeCommit?.("updatePolicy");

    const commitNow = getNow();
    const commitNowMs = commitNow.getTime();
    const commitNowIso = commitNow.toISOString();
    const adminCheckSql = activeGlobalRoleExistsSql("?", "ur.role = 'admin'");

    const results = await deps.db.batch([
      deps.db
        .prepare(
          `UPDATE pastoral_office_policy
           SET cutoff_hours = ?, updated_at = ?
           WHERE singleton = 1
             AND ${liveSessionSql}
             AND ${adminCheckSql}`,
        )
        .bind(
          rawHours,
          commitNowIso,
          actor.session.tokenHash,
          actor.userId,
          commitNowMs,
          actor.userId,
        ),
      deps.db
        .prepare(
          `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
           SELECT ?, 'pastoral_office.policy_updated', 'pastoral_office_policy', 'global', ?
           WHERE changes() = 1`,
        )
        .bind(actor.userId, JSON.stringify({ cutoff_hours: rawHours })),
    ]);

    if ((results[0]?.meta.changes ?? 0) === 1) {
      return jsonReply({ cutoff_hours: rawHours });
    }

    const refreshed = await resolveLiveActor(getNow().getTime());
    if (!refreshed) return unauthenticatedReply();
    return errorReply(403, "42501", "Somente a administração pode alterar o prazo do gabinete.");
  }

  async function handleNotices(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "PATCH") {
      return methodNotAllowed(["GET", "PATCH"]);
    }
    if (request.method === "PATCH") {
      const originError = ensureSameOriginOrReply(request);
      if (originError) return originError;
    }
    const actor = await resolveLiveActor(getNow().getTime());
    if (!actor) return unauthenticatedReply();
    const events =
      "event_type IN ('pastoral_office.booking_created', 'pastoral_office.booking_cancelled', 'pastoral_office.booking_rescheduled')";
    const params = new URL(request.url).searchParams;
    if (request.method === "PATCH") {
      const id = params.get("id");
      if (!isValidUuid(id)) return errorReply(400, "22023", "Aviso inválido.");
      const result = await deps.db
        .prepare(
          `
        UPDATE notifications SET read_at = COALESCE(read_at, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        WHERE id = ? AND user_id = ? AND ${events} AND ${liveSessionSql}
      `,
        )
        .bind(id, actor.userId, actor.session.tokenHash, actor.userId, getNow().getTime())
        .run();
      return result.meta.changes === 1
        ? jsonReply({ ok: true })
        : errorReply(404, "P0002", "Aviso indisponível.");
    }
    const before = params.get("before");
    if (before !== null && !isValidUuid(before))
      return errorReply(400, "22023", "Página inválida.");
    const { results } = await deps.db
      .prepare(
        `
      SELECT id, title, body, read_at, target_path FROM notifications
      WHERE user_id = ? AND ${events} AND ${liveSessionSql}
        AND (? IS NULL OR rowid < (SELECT rowid FROM notifications WHERE id = ? AND user_id = ? AND ${events}))
      ORDER BY rowid DESC LIMIT 11
    `,
      )
      .bind(
        actor.userId,
        actor.session.tokenHash,
        actor.userId,
        getNow().getTime(),
        before,
        before,
        actor.userId,
      )
      .all<{
        id: string;
        title: string;
        body: string;
        read_at: string | null;
        target_path: string;
      }>();
    const items = results.slice(0, 10).map(({ id, title, body, read_at, target_path }) => ({
      id,
      title,
      body,
      read: read_at !== null,
      tab: target_path === "/dashboard/gabinete?aba=pastor" ? "pastor" : "meus",
    }));
    return jsonReply({ items, next: results.length > items.length ? items.at(-1)?.id : null });
  }

  return {
    handleNotices,
    handleAccess,
    handleSlotsCollection,
    handleSlotItem,
    handleBookingsCollection,
    handleBookingItem,
    handleBookingNotes,
    handleAccountsSearch,
    handlePolicy,
  };
}
