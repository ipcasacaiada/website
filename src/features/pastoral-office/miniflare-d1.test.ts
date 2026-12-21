import fs from "node:fs";
import path from "node:path";
import { Miniflare } from "miniflare";
import { describe, expect, it } from "vitest";
import type { ActiveSessionContext } from "@/server/auth";
import { createPastoralOfficeService } from "./service.server";
import type {
  OpenSlotItem,
  PastoralOfficeAccess,
  PastoralOfficeBookingItem,
  PastoralOfficeNote,
  PastorSlotItem,
  PortalAccountSuggestion,
} from "./types";

const ORIGIN = "http://localhost:3000";
const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

/**
 * Divide SQL de migrações D1 preservando blocos `CREATE TRIGGER ... BEGIN ... END;`.
 */
function splitSqlStatements(sql: string): string[] {
  const cleaned = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  const statements: string[] = [];
  let current = "";
  let inTriggerBody = false;

  for (const line of cleaned.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^CREATE\s+TRIGGER\b/i.test(trimmed)) {
      inTriggerBody = true;
    }

    current += (current ? "\n" : "") + line;

    if (inTriggerBody) {
      if (/^END\s*;\s*$/i.test(trimmed)) {
        const stmt = current.trim().replace(/;$/, "");
        if (stmt && !/^PRAGMA\b/i.test(stmt)) statements.push(stmt);
        current = "";
        inTriggerBody = false;
      }
    } else if (trimmed.endsWith(";")) {
      const stmt = current.trim().replace(/;$/, "");
      if (stmt && !/^PRAGMA\b/i.test(stmt)) statements.push(stmt);
      current = "";
    }
  }

  const tail = current.trim().replace(/;$/, "");
  if (tail && !/^PRAGMA\b/i.test(tail)) statements.push(tail);
  return statements;
}

function makeBarrier(count: number) {
  let arrived = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    arrived += 1;
    if (arrived === count) release();
    await gate;
  };
}

function jsonReq(
  pathname: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
  origin: string | null = ORIGIN,
): Request {
  const headers: Record<string, string> = {};
  if (origin !== null) headers.Origin = origin;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  return new Request(`${ORIGIN}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Gabinete Pastoral agendável em Cloudflare D1 real (Miniflare)", () => {
  it("valida migrações 0001..0007, G1–G10, corridas reais em D1, prazo de 12h, sigilo de notas e revogação", async () => {
    const mf = new Miniflare({
      workers: [
        {
          config: {
            name: "pastoral-office-d1-test",
            compatibilityDate: "2026-12-07",
            manifest: {
              mainModule: "worker.mjs",
              modules: {
                "worker.mjs": {
                  type: "esm",
                  contents: "export default { fetch() { return new Response('ok'); } };",
                },
              },
            },
            env: {
              DB: { type: "d1", name: "website-pastoral-office-test" },
            },
          },
        },
      ],
    });

    try {
      const db = (await mf.getD1Database("DB")) as unknown as D1Database;

      for (const file of [
        "0001_initial.sql",
        "0002_seed.sql",
        "0003_auth_email.sql",
        "0004_editorial_mfa.sql",
        "0005_bulletins.sql",
        "0006_devotionals.sql",
        "0007_pastoral_office.sql",
      ]) {
        if (file === "0007_pastoral_office.sql") {
          await db.batch([
            db.prepare(
              "INSERT INTO users (id, email, password_hash) VALUES ('previous', 'upgrade@example.invalid', 'fixture')",
            ),
            db.prepare(
              "INSERT INTO profiles (id, full_name, email) VALUES ('previous', 'Teste de migração', 'upgrade@example.invalid')",
            ),
            db.prepare(
              "INSERT INTO user_roles (id, user_id, role, scope_type, scope_id, active, granted_by, granted_at) VALUES ('previous-role','previous','elder','congregation','synthetic-scope',0,'previous','2026-01-01')",
            ),
            db.prepare(
              "INSERT INTO notifications (id,user_id,title) VALUES ('previous-notice','previous','Aviso anterior')",
            ),
          ]);
        }
        const sql = fs.readFileSync(path.join(REPO_ROOT, "migrations", file), "utf8");
        for (const stmt of splitSqlStatements(sql)) {
          await db.prepare(stmt).run();
        }
      }

      expect(await db.prepare("SELECT * FROM user_roles WHERE id='previous-role'").first()).toEqual(
        {
          id: "previous-role",
          user_id: "previous",
          role: "elder",
          scope_type: "congregation",
          scope_id: "synthetic-scope",
          active: 0,
          granted_by: "previous",
          granted_at: "2026-01-01",
        },
      );
      expect(
        await db
          .prepare("SELECT title, event_type FROM notifications WHERE id='previous-notice'")
          .first(),
      ).toEqual({ title: "Aviso anterior", event_type: null });
      expect((await db.prepare("PRAGMA foreign_key_check").all()).results).toEqual([]);

      // Relógio controlável no teste para provar fronteira inclusiva de 12h ao milissegundo.
      let currentNowMs = Date.UTC(2030, 5, 1, 15, 0, 0); // 2030-06-01 12:00 Recife
      const getNow = () => new Date(currentNowMs);

      const ids = {
        pastor: "30000000-0000-4000-8000-000000000001",
        elder: "30000000-0000-4000-8000-000000000002",
        secretary: "30000000-0000-4000-8000-000000000003",
        admin: "30000000-0000-4000-8000-000000000004",
        memberA: "30000000-0000-4000-8000-000000000005",
        memberB: "30000000-0000-4000-8000-000000000006",
        visitor: "30000000-0000-4000-8000-000000000007",
        scopedElder: "30000000-0000-4000-8000-000000000008",
        inactiveUser: "30000000-0000-4000-8000-000000000009",
      };

      const seedAccount = async (opts: {
        id: string;
        email: string;
        fullName: string;
        role: string;
        scopeType?: string | null;
        scopeId?: string | null;
        active?: number;
        membershipStatus?: string;
      }): Promise<ActiveSessionContext> => {
        const active = opts.active ?? 1;
        await db.batch([
          db
            .prepare(
              `INSERT INTO users (id, email, password_hash, active, email_verified_at)
               VALUES (?, ?, 'pbkdf2$210000$salt$hash', ?, '2026-01-01T00:00:00.000Z')`,
            )
            .bind(opts.id, opts.email, active),
          db
            .prepare(
              `INSERT INTO profiles (id, full_name, email, membership_status, active)
               VALUES (?, ?, ?, ?, ?)`,
            )
            .bind(opts.id, opts.fullName, opts.email, opts.membershipStatus ?? "member", active),
          db
            .prepare(
              `INSERT INTO user_roles (id, user_id, role, scope_type, scope_id, active)
               VALUES (?, ?, ?, ?, ?, 1)`,
            )
            .bind(
              `role-${opts.id}-${opts.role}`,
              opts.id,
              opts.role,
              opts.scopeType ?? null,
              opts.scopeId ?? null,
            ),
          db
            .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(`tok-${opts.id}`, opts.id, currentNowMs + 30 * 86_400_000),
        ]);
        return {
          tokenHash: `tok-${opts.id}`,
          userId: opts.id,
          email: opts.email,
          expiresAt: currentNowMs + 30 * 86_400_000,
        };
      };

      const sessions = {
        pastor: await seedAccount({
          id: ids.pastor,
          email: "gab-pastor@example.invalid",
          fullName: "Pr. Teste Gabinete",
          role: "pastor",
        }),
        elder: await seedAccount({
          id: ids.elder,
          email: "gab-elder@example.invalid",
          fullName: "Pb. Teste Gabinete",
          role: "elder",
        }),
        secretary: await seedAccount({
          id: ids.secretary,
          email: "gab-sec@example.invalid",
          fullName: "Secretaria Gabinete",
          role: "secretary",
        }),
        admin: await seedAccount({
          id: ids.admin,
          email: "gab-admin@example.invalid",
          fullName: "Admin Gabinete",
          role: "admin",
        }),
        memberA: await seedAccount({
          id: ids.memberA,
          email: "gab-member-a@example.invalid",
          fullName: "PrivadoNome Titular A",
          role: "member",
        }),
        memberB: await seedAccount({
          id: ids.memberB,
          email: "gab-member-b@example.invalid",
          fullName: "PrivadoNome Titular B",
          role: "member",
        }),
        visitor: await seedAccount({
          id: ids.visitor,
          email: "gab-visitor@example.invalid",
          fullName: "Visitante Gabinete",
          role: "visitor",
          membershipStatus: "visitor",
        }),
        scopedElder: await seedAccount({
          id: ids.scopedElder,
          email: "gab-scoped@example.invalid",
          fullName: "Presbítero Escopado",
          role: "elder",
          scopeType: "congregation",
          scopeId: "00000000-0000-4000-8000-000000000001",
        }),
        inactiveUser: await seedAccount({
          id: ids.inactiveUser,
          email: "gab-inactive@example.invalid",
          fullName: "Conta Inativa",
          role: "member",
          active: 0,
        }),
      };

      const svcFor = (
        session: ActiveSessionContext | null,
        beforeCommit?: (op: string) => Promise<void>,
      ) =>
        createPastoralOfficeService({
          db,
          readSession: async () => session,
          now: getNow,
          beforeCommit,
        });

      // 0) Sem sessão ou conta inativa -> 401 em todos os endpoints; CSRF bloqueia cross-origin.
      expect((await svcFor(null).handleAccess(jsonReq("/api/gabinete/access", "GET"))).status).toBe(
        401,
      );
      expect(
        (await svcFor(sessions.inactiveUser).handleAccess(jsonReq("/api/gabinete/access", "GET")))
          .status,
      ).toBe(401);
      expect(
        (
          await svcFor(sessions.pastor).handleSlotsCollection(
            jsonReq("/api/gabinete/slots", "POST", {}, "https://evil.example"),
          )
        ).status,
      ).toBe(403);

      // 1) G1 & G6: Pastor global e Presbítero global em igualdade; Presbítero escopado negado!
      const scopedAccess = (await (
        await svcFor(sessions.scopedElder).handleAccess(jsonReq("/api/gabinete/access", "GET"))
      ).json()) as PastoralOfficeAccess;
      expect(scopedAccess.isAttendant).toBe(false);

      const scopedCreate = await svcFor(sessions.scopedElder).handleSlotsCollection(
        jsonReq("/api/gabinete/slots", "POST", {
          recifeDate: "2030-06-15",
          startTime: "14:00",
          endTime: "15:00",
          slotDurationMinutes: 60,
          modality: "presencial",
        }),
      );
      expect(scopedCreate.status).toBe(403);

      const pastorCreateRes = await svcFor(sessions.pastor).handleSlotsCollection(
        jsonReq("/api/gabinete/slots", "POST", {
          recifeDate: "2030-06-15",
          startTime: "14:00",
          endTime: "17:00",
          slotDurationMinutes: 60,
          modality: "presencial",
          locationHint: "Sala Pastoral 1",
        }),
      );
      expect(pastorCreateRes.status).toBe(201);
      const pastorSlots = (await pastorCreateRes.json()) as PastorSlotItem[];
      expect(pastorSlots).toHaveLength(3);

      // Sobreposição atômica na mesma agenda rejeita lote inteiro sem gravar vagas parciais!
      const overlapRes = await svcFor(sessions.pastor).handleSlotsCollection(
        jsonReq("/api/gabinete/slots", "POST", {
          recifeDate: "2030-06-15",
          startTime: "13:00",
          endTime: "15:00",
          slotDurationMinutes: 60,
          modality: "presencial",
        }),
      );
      expect(overlapRes.status).toBe(409);
      const pastorMySlotsAfterOverlap = (await (
        await svcFor(sessions.pastor).handleSlotsCollection(
          jsonReq("/api/gabinete/slots?mine=1", "GET"),
        )
      ).json()) as PastorSlotItem[];
      expect(pastorMySlotsAfterOverlap).toHaveLength(3);

      const elderCreateRes = await svcFor(sessions.elder).handleSlotsCollection(
        jsonReq("/api/gabinete/slots", "POST", {
          recifeDate: "2030-06-15",
          startTime: "08:00",
          endTime: "14:00",
          slotDurationMinutes: 60,
          modality: "online",
          locationHint: "Sala Presbítero",
        }),
      );
      expect(elderCreateRes.status).toBe(201);
      const elderSlots = (await elderCreateRes.json()) as PastorSlotItem[];
      expect(elderSlots).toHaveLength(6);

      // Isolamento entre agendas: presbítero não encerra vaga de pastor nem agenda em nome de terceiro nela.
      expect(
        (
          await svcFor(sessions.elder).handleSlotItem(
            jsonReq(`/api/gabinete/slots/${pastorSlots[0].id}`, "DELETE"),
            pastorSlots[0].id,
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await svcFor(sessions.elder).handleBookingsCollection(
            jsonReq("/api/gabinete/bookings", "POST", {
              mode: "on_behalf",
              slotId: pastorSlots[0].id,
              attendeeKind: "external",
              attendeeName: "Indevido",
            }),
          )
        ).status,
      ).toBe(403);

      // Atendente não faz autoagendamento na própria vaga.
      expect(
        (
          await svcFor(sessions.pastor).handleBookingsCollection(
            jsonReq("/api/gabinete/bookings", "POST", {
              mode: "self",
              slotId: pastorSlots[0].id,
            }),
          )
        ).status,
      ).toBe(400);

      // 2) G3: CORRIDA REAL EM D1 — duas pessoas disputam exatamente a mesma vaga em paralelo!
      const raceBarrier1 = makeBarrier(2);
      const [race1A, race1B] = await Promise.all([
        svcFor(sessions.memberA, () => raceBarrier1()).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", {
            mode: "self",
            slotId: pastorSlots[0].id,
            attendeeContact: "ContatoPrivadoRaceA",
            reasonSummary: "AssuntoPrivadoRaceA",
          }),
        ),
        svcFor(sessions.memberB, () => raceBarrier1()).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", {
            mode: "self",
            slotId: pastorSlots[0].id,
            attendeeContact: "ContatoPrivadoRaceB",
            reasonSummary: "AssuntoPrivadoRaceB",
          }),
        ),
      ]);
      expect([race1A.status, race1B.status].sort()).toEqual([201, 409]);
      const race1LoserBody = (await (race1A.status === 409 ? race1A : race1B).json()) as {
        code: string;
        error: string;
      };
      expect(race1LoserBody.code).toBe("23505");
      expect(race1LoserBody.error).not.toContain("PrivadoNome");

      const activeOnSlot0 = await db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM pastoral_office_bookings WHERE slot_id = ? AND status = 'confirmed'",
        )
        .bind(pastorSlots[0].id)
        .first<{ cnt: number }>();
      expect(activeOnSlot0?.cnt).toBe(1);

      // CORRIDA REAL 2: Visitante logado vs Secretaria (externo sem conta) pela mesma vaga!
      const raceBarrier2 = makeBarrier(2);
      const [race2Visitor, race2Sec] = await Promise.all([
        svcFor(sessions.visitor, () => raceBarrier2()).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", {
            mode: "self",
            slotId: pastorSlots[1].id,
          }),
        ),
        svcFor(sessions.secretary, () => raceBarrier2()).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", {
            mode: "on_behalf",
            slotId: pastorSlots[1].id,
            attendeeKind: "external",
            attendeeName: "Externo Corrida",
            attendeeContact: "81900001111",
          }),
        ),
      ]);
      expect([race2Visitor.status, race2Sec.status].sort()).toEqual([201, 409]);

      // 3) G4: Secretaria agenda para externo sem conta e busca contas mínimas; usuário comum negado.
      expect(
        (
          await svcFor(sessions.memberA).handleAccountsSearch(
            jsonReq("/api/gabinete/accounts?q=Privado", "GET"),
          )
        ).status,
      ).toBe(403);
      const searchRes = await svcFor(sessions.secretary).handleAccountsSearch(
        jsonReq("/api/gabinete/accounts?q=PrivadoNome", "GET"),
      );
      expect(searchRes.status).toBe(200);
      const foundAccounts = (await searchRes.json()) as PortalAccountSuggestion[];
      expect(foundAccounts.map((a) => a.id).sort()).toEqual([ids.memberA, ids.memberB].sort());
      // Nunca expõe e-mail, telefone ou outros campos sensíveis!
      for (const acc of foundAccounts) {
        expect(Object.keys(acc).sort()).toEqual(["full_name", "id"]);
      }

      const secExternalRes = await svcFor(sessions.secretary).handleBookingsCollection(
        jsonReq("/api/gabinete/bookings", "POST", {
          mode: "on_behalf",
          slotId: pastorSlots[2].id,
          attendeeKind: "external",
          attendeeName: "Pessoa Externa Sem Conta",
          attendeeContact: "81988887777",
          reasonSummary: "MotivoPrivadoExterno",
        }),
      );
      expect(secExternalRes.status).toBe(201);
      const secExternalBooking = (await secExternalRes.json()) as {
        id: string;
        booked_by_role: string;
        booked_on_behalf: boolean;
        attendee_kind: string;
      };
      expect(secExternalBooking.booked_by_role).toBe("secretary");
      expect(secExternalBooking.booked_on_behalf).toBe(true);
      expect(secExternalBooking.attendee_kind).toBe("external");

      // 4) G5 & G6: Presbítero agenda na própria vaga, grava/edita nota confidencial; sigilo absoluto!
      const elderOnBehalfRes = await svcFor(sessions.elder).handleBookingsCollection(
        jsonReq("/api/gabinete/bookings", "POST", {
          mode: "on_behalf",
          slotId: elderSlots[0].id,
          attendeeKind: "account",
          attendeeUserId: ids.memberA,
          attendeeContact: "ContatoPrivadoElder",
          reasonSummary: "AssuntoPrivadoElder",
        }),
      );
      expect(elderOnBehalfRes.status).toBe(201);
      const elderBooking = (await elderOnBehalfRes.json()) as {
        id: string;
        booked_by_role: string;
      };
      expect(elderBooking.booked_by_role).toBe("elder");

      const noteCreateRes = await svcFor(sessions.elder).handleBookingNotes(
        jsonReq(`/api/gabinete/bookings/${elderBooking.id}/notes`, "POST", {
          content: "NotaConfidencialSentinela0007",
        }),
        elderBooking.id,
      );
      expect(noteCreateRes.status).toBe(201);
      const savedNote = (await noteCreateRes.json()) as PastoralOfficeNote;

      const noteEditRes = await svcFor(sessions.elder).handleBookingNotes(
        jsonReq(`/api/gabinete/bookings/${elderBooking.id}/notes`, "POST", {
          noteId: savedNote.id,
          content: "NotaConfidencialSentinela0007Editada",
        }),
        elderBooking.id,
      );
      expect(noteEditRes.status).toBe(200);

      const elderNotes = (await (
        await svcFor(sessions.elder).handleBookingNotes(
          jsonReq(`/api/gabinete/bookings/${elderBooking.id}/notes`, "GET"),
          elderBooking.id,
        )
      ).json()) as PastoralOfficeNote[];
      expect(elderNotes).toHaveLength(1);
      expect(elderNotes[0].content).toBe("NotaConfidencialSentinela0007Editada");

      // Nenhum outro perfil (titular, outro pastor, secretaria, admin, visitante) lê ou edita notas!
      for (const other of [
        sessions.memberA,
        sessions.pastor,
        sessions.secretary,
        sessions.admin,
        sessions.visitor,
      ]) {
        expect(
          (
            await svcFor(other).handleBookingNotes(
              jsonReq(`/api/gabinete/bookings/${elderBooking.id}/notes`, "GET"),
              elderBooking.id,
            )
          ).status,
        ).toBe(403);
        expect(
          (
            await svcFor(other).handleBookingNotes(
              jsonReq(`/api/gabinete/bookings/${elderBooking.id}/notes`, "POST", {
                content: "Tentativa indevida",
              }),
              elderBooking.id,
            )
          ).status,
        ).toBe(403);
      }

      // Listagens do titular e da secretaria omitem acesso e contagem de notas.
      const mineList = (await (
        await svcFor(sessions.memberA).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings?scope=mine", "GET"),
        )
      ).json()) as PastoralOfficeBookingItem[];
      const mineElderEntry = mineList.find((b) => b.id === elderBooking.id)!;
      expect(mineElderEntry.can_access_notes).toBe(false);
      expect(mineElderEntry.notes_count).toBeNull();
      expect(JSON.stringify(mineList)).not.toContain("NotaConfidencialSentinela0007");

      const secList = (await (
        await svcFor(sessions.secretary).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings?scope=secretary", "GET"),
        )
      ).json()) as PastoralOfficeBookingItem[];
      const secElderEntry = secList.find((b) => b.id === elderBooking.id)!;
      expect(secElderEntry.can_access_notes).toBe(false);
      expect(secElderEntry.notes_count).toBeNull();
      expect(JSON.stringify(secList)).not.toContain("NotaConfidencialSentinela0007");

      // 5) G7 & G8: Bloqueio de vaga ocupada exige decisão explícita; remarcação encadeada preserva histórico!
      const naiveCancelBooked = await svcFor(sessions.elder).handleSlotItem(
        jsonReq(`/api/gabinete/slots/${elderSlots[0].id}`, "DELETE"),
        elderSlots[0].id,
      );
      expect(naiveCancelBooked.status).toBe(400);

      // Titular remarca elderBooking (slot 0 -> slot 1): vaga 0 reabre, histórico vincula os dois!
      const memberRescheduleRes = await svcFor(sessions.memberA).handleBookingItem(
        jsonReq(`/api/gabinete/bookings/${elderBooking.id}`, "PATCH", {
          action: "change",
          targetSlotId: elderSlots[1].id,
          blockSource: false,
          reason: "MotivoPrivadoRemarcacao",
        }),
        elderBooking.id,
      );
      expect(memberRescheduleRes.status).toBe(200);
      const memberReschedule = (await memberRescheduleRes.json()) as {
        id: string;
        new_booking_id: string;
        slot_reopened: boolean;
      };
      expect(memberReschedule.slot_reopened).toBe(true);
      expect(memberReschedule.new_booking_id).toBeTruthy();

      // Presbítero bloqueia slot 1 remarcando para slot 2 (encadeamento B1 -> B2 -> B3).
      const blockRescheduleRes = await svcFor(sessions.elder).handleBookingItem(
        jsonReq(`/api/gabinete/bookings/${memberReschedule.new_booking_id}`, "PATCH", {
          action: "change",
          targetSlotId: elderSlots[2].id,
          blockSource: true,
          reason: "CompromissoPrivadoPresbitero",
        }),
        memberReschedule.new_booking_id,
      );
      expect(blockRescheduleRes.status).toBe(200);
      const blockReschedule = (await blockRescheduleRes.json()) as {
        id: string;
        new_booking_id: string;
        slot_reopened: boolean;
      };
      expect(blockReschedule.slot_reopened).toBe(false);

      // Confere encadeamento completo B1 -> B2 -> B3 na visão do presbítero e do titular!
      const elderBookings = (await (
        await svcFor(sessions.elder).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings?scope=pastor", "GET"),
        )
      ).json()) as PastoralOfficeBookingItem[];
      const b1 = elderBookings.find((b) => b.id === elderBooking.id)!;
      const b2 = elderBookings.find((b) => b.id === memberReschedule.new_booking_id)!;
      const b3 = elderBookings.find((b) => b.id === blockReschedule.new_booking_id)!;
      expect(b1.next_booking_id).toBe(b2.id);
      expect(b1.notes_count).toBe(1); // Notas permanecem preservadas no registro original!
      expect(b2.previous_booking_id).toBe(b1.id);
      expect(b2.next_booking_id).toBe(b3.id);
      expect(b3.previous_booking_id).toBe(b2.id);
      expect(b3.status).toBe("confirmed");
      expect(b3.booked_by_role).toBe("elder");

      // Titular não pode bloquear vaga (blockSource = true -> 403).
      expect(
        (
          await svcFor(sessions.memberA).handleBookingItem(
            jsonReq(`/api/gabinete/bookings/${b3.id}`, "PATCH", {
              action: "change",
              targetSlotId: null,
              blockSource: true,
            }),
            b3.id,
          )
        ).status,
      ).toBe(403);

      // Bloqueio com cancelamento encerra vaga 2 sem reabrir!
      const blockCancelRes = await svcFor(sessions.elder).handleBookingItem(
        jsonReq(`/api/gabinete/bookings/${b3.id}`, "PATCH", {
          action: "change",
          targetSlotId: null,
          blockSource: true,
        }),
        b3.id,
      );
      expect(blockCancelRes.status).toBe(200);
      const slot2Row = await db
        .prepare("SELECT status FROM pastoral_office_slots WHERE id = ?")
        .bind(elderSlots[2].id)
        .first<{ status: string }>();
      expect(slot2Row?.status).toBe("cancelled");

      // 6) CORRIDA REAL 3 EM D1: Disputa concorrente pela MESMA vaga de destino em remarcação+bloqueio!
      // Reserva elderSlots[3] (memberA) e elderSlots[4] (memberB), disputando elderSlots[5] como destino.
      const bookOriginA = (await (
        await svcFor(sessions.memberA).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", {
            mode: "self",
            slotId: elderSlots[3].id,
          }),
        )
      ).json()) as { id: string };
      const bookOriginB = (await (
        await svcFor(sessions.memberB).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", {
            mode: "self",
            slotId: elderSlots[4].id,
          }),
        )
      ).json()) as { id: string };

      const targetRaceBarrier = makeBarrier(2);
      const [moveA, moveB] = await Promise.all([
        svcFor(sessions.elder, () => targetRaceBarrier()).handleBookingItem(
          jsonReq(`/api/gabinete/bookings/${bookOriginA.id}`, "PATCH", {
            action: "change",
            targetSlotId: elderSlots[5].id,
            blockSource: true,
          }),
          bookOriginA.id,
        ),
        svcFor(sessions.elder, () => targetRaceBarrier()).handleBookingItem(
          jsonReq(`/api/gabinete/bookings/${bookOriginB.id}`, "PATCH", {
            action: "change",
            targetSlotId: elderSlots[5].id,
            blockSource: true,
          }),
          bookOriginB.id,
        ),
      ]);
      expect([moveA.status, moveB.status].sort()).toEqual([200, 409]);

      const aWon = moveA.status === 200;
      const winnerOriginSlot = aWon ? elderSlots[3].id : elderSlots[4].id;
      const loserOriginSlot = aWon ? elderSlots[4].id : elderSlots[3].id;
      const loserBookingId = aWon ? bookOriginB.id : bookOriginA.id;

      // Vencedor bloqueou origem e ocupou destino; perdedor preservou origem e reserva confirmada!
      const slotStates = await db
        .prepare("SELECT id, status FROM pastoral_office_slots WHERE id IN (?, ?, ?)")
        .bind(winnerOriginSlot, loserOriginSlot, elderSlots[5].id)
        .all<{ id: string; status: string }>();
      const stateById = new Map(slotStates.results.map((r) => [r.id, r.status]));
      expect(stateById.get(winnerOriginSlot)).toBe("cancelled");
      expect(stateById.get(loserOriginSlot)).toBe("booked");
      expect(stateById.get(elderSlots[5].id)).toBe("booked");

      const loserRow = await db
        .prepare("SELECT status FROM pastoral_office_bookings WHERE id = ?")
        .bind(loserBookingId)
        .first<{ status: string }>();
      expect(loserRow?.status).toBe("confirmed");

      // CORRIDA REAL 4: Edição/cancelamento concorrente sobre a MESMA reserva (titular vs presbítero)!
      const sameBookingBarrier = makeBarrier(2);
      const loserSession = aWon ? sessions.memberB : sessions.memberA;
      const [cancelByOwner, completeByElder] = await Promise.all([
        svcFor(loserSession, () => sameBookingBarrier()).handleBookingItem(
          jsonReq(`/api/gabinete/bookings/${loserBookingId}`, "PATCH", {
            action: "change",
            targetSlotId: null,
            blockSource: false,
          }),
          loserBookingId,
        ),
        svcFor(sessions.elder, () => sameBookingBarrier()).handleBookingItem(
          jsonReq(`/api/gabinete/bookings/${loserBookingId}`, "PATCH", {
            action: "complete",
          }),
          loserBookingId,
        ),
      ]);
      expect([cancelByOwner.status, completeByElder.status].sort()).toEqual([200, 400]);

      // 7) G9 & G10: Fronteira exata de 12h (inclusivo), política de admin e corrida de mudança de prazo!
      const policyRead = (await (
        await svcFor(sessions.memberA).handlePolicy(jsonReq("/api/gabinete/policy", "GET"))
      ).json()) as { cutoff_hours: number };
      expect(policyRead.cutoff_hours).toBe(12);

      // Somente admin altera prazo!
      for (const nonAdmin of [
        sessions.memberA,
        sessions.secretary,
        sessions.pastor,
        sessions.elder,
      ]) {
        expect(
          (
            await svcFor(nonAdmin).handlePolicy(
              jsonReq("/api/gabinete/policy", "PUT", { cutoffHours: 6 }),
            )
          ).status,
        ).toBe(403);
      }

      // Cria 3 vagas para 2030-06-02 às 15:00, 16:00 e 17:00 Recife (18:00, 19:00, 20:00 UTC).
      const boundaryCreate = await svcFor(sessions.elder).handleSlotsCollection(
        jsonReq("/api/gabinete/slots", "POST", {
          recifeDate: "2030-06-02",
          startTime: "15:00",
          endTime: "18:00",
          slotDurationMinutes: 60,
          modality: "presencial",
        }),
      );
      expect(boundaryCreate.status).toBe(201);
      const [slot15h, slot16h, slot17h] = (await boundaryCreate.json()) as PastorSlotItem[];

      const booking15h = (await (
        await svcFor(sessions.memberA).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", { mode: "self", slotId: slot15h.id }),
        )
      ).json()) as { id: string };
      const booking16h = (await (
        await svcFor(sessions.memberA).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", { mode: "self", slotId: slot16h.id }),
        )
      ).json()) as { id: string };

      // Move relógio para EXATAMENTE 12h antes de 15:00 Recife -> 03:00:00.000 Recife (06:00:00.000 UTC).
      currentNowMs = Date.UTC(2030, 5, 2, 6, 0, 0, 0);
      const atExactLimit = await svcFor(sessions.memberA).handleBookingItem(
        jsonReq(`/api/gabinete/bookings/${booking15h.id}`, "PATCH", {
          action: "change",
          targetSlotId: null,
          blockSource: false,
        }),
        booking15h.id,
      );
      expect(atExactLimit.status).toBe(200); // Fronteira inclusiva: 03:00:00.000 permitido!

      // Move relógio para 1ms APÓS o limite de 16:00 Recife -> 04:00:00.001 Recife (07:00:00.001 UTC).
      currentNowMs = Date.UTC(2030, 5, 2, 7, 0, 0, 1);
      const oneMsAfter = await svcFor(sessions.memberA).handleBookingItem(
        jsonReq(`/api/gabinete/bookings/${booking16h.id}`, "PATCH", {
          action: "change",
          targetSlotId: null,
          blockSource: false,
        }),
        booking16h.id,
      );
      expect(oneMsAfter.status).toBe(400); // 1ms depois -> negado!

      // CORRIDA DE MUDANÇA DE PRAZO: Admin reduz prazo para 6h -> titular inicia cancelamento ->
      // durante beforeCommit, admin endurece prazo de volta para 12h -> commit atômico D1 RECUSA!
      expect(
        (
          await svcFor(sessions.admin).handlePolicy(
            jsonReq("/api/gabinete/policy", "PUT", { cutoffHours: 6 }),
          )
        ).status,
      ).toBe(200);

      const tightenedDuringWait = await svcFor(sessions.memberA, async () => {
        const res = await svcFor(sessions.admin).handlePolicy(
          jsonReq("/api/gabinete/policy", "PUT", { cutoffHours: 12 }),
        );
        expect(res.status).toBe(200);
      }).handleBookingItem(
        jsonReq(`/api/gabinete/bookings/${booking16h.id}`, "PATCH", {
          action: "change",
          targetSlotId: null,
          blockSource: false,
        }),
        booking16h.id,
      );
      expect(tightenedDuringWait.status).toBe(400);

      // Secretaria consegue remarcar a reserva dentro das 12h (antes do início)!
      const secHelp = await svcFor(sessions.secretary).handleBookingItem(
        jsonReq(`/api/gabinete/bookings/${booking16h.id}`, "PATCH", {
          action: "change",
          targetSlotId: slot17h.id,
          blockSource: false,
        }),
        booking16h.id,
      );
      expect(secHelp.status).toBe(200);

      // 8) Privacidade: NENHUM aviso interno nem log de auditoria contém dados sensíveis/notas!
      const allNotifs = await db
        .prepare(
          "SELECT user_id, title, body, target_path, event_type FROM notifications WHERE event_type IS NOT NULL",
        )
        .all<{
          user_id: string;
          title: string;
          body: string;
          target_path: string;
          event_type: string;
        }>();
      expect(allNotifs.results.length).toBeGreaterThan(0);
      const notifDump = JSON.stringify(allNotifs.results);
      expect(notifDump).not.toMatch(
        /PrivadoNome|ContatoPrivado|AssuntoPrivado|MotivoPrivado|CompromissoPrivado|NotaConfidencialSentinela0007|@example\.invalid/i,
      );
      for (const n of allNotifs.results) {
        expect(n.target_path).toBe(
          n.user_id === ids.elder || n.user_id === ids.pastor
            ? "/dashboard/gabinete?aba=pastor"
            : "/dashboard/gabinete?aba=meus",
        );
        expect(n.event_type).toMatch(/^pastoral_office\.booking_(created|cancelled|rescheduled)$/);
      }

      const notices = "/api/gabinete/avisos";
      expect((await svcFor(null).handleNotices(jsonReq(notices, "GET"))).status).toBe(401);
      const getNotices = (suffix = "") =>
        svcFor(sessions.memberA)
          .handleNotices(jsonReq(notices + suffix, "GET"))
          .then(
            (r) =>
              r.json() as Promise<{
                items: { id: string; read: boolean; tab: string }[];
                next: string | null;
              }>,
          );
      await db.batch(
        Array.from({ length: 12 }, () =>
          db
            .prepare(
              "INSERT INTO notifications(id,user_id,title,body,target_path,event_type) VALUES (?,?,'Aviso de teste','Teste','/dashboard/gabinete?aba=meus','pastoral_office.booking_created')",
            )
            .bind(crypto.randomUUID(), ids.memberA),
        ),
      );
      const first = await getNotices();
      expect(first.items).toHaveLength(10);
      expect(first.items.every((n) => n.tab === "meus" && !n.read)).toBe(true);
      const second = await getNotices("?before=" + first.next);
      expect(second.items.length).toBeGreaterThanOrEqual(2);
      expect(second.items.some((n) => first.items.some((m) => m.id === n.id))).toBe(false);
      const mark = (account: ActiveSessionContext) =>
        svcFor(account).handleNotices(jsonReq(notices + "?id=" + first.items[0].id, "PATCH"));
      expect((await mark(sessions.memberB)).status).toBe(404);
      expect((await mark(sessions.memberA)).status).toBe(200);
      expect((await mark(sessions.memberA)).status).toBe(200);
      expect((await getNotices()).items[0].read).toBe(true);
      const foreignCursor = await svcFor(sessions.memberB).handleNotices(
        jsonReq(notices + "?before=" + first.next, "GET"),
      );
      expect(await foreignCursor.json()).toEqual({ items: [], next: null });

      const allAudits = await db
        .prepare("SELECT action, metadata FROM audit_logs WHERE action LIKE 'pastoral_office.%'")
        .all<{ action: string; metadata: string }>();
      expect(allAudits.results.length).toBeGreaterThan(0);
      const auditDump = JSON.stringify(allAudits.results);
      expect(auditDump).not.toMatch(
        /PrivadoNome|ContatoPrivado|AssuntoPrivado|MotivoPrivado|CompromissoPrivado|NotaConfidencialSentinela0007|@example\.invalid/i,
      );

      // 9) Revogação de papel em tempo real bloqueia leitura de notas, grade e vagas abertas!
      await db
        .prepare("UPDATE user_roles SET active = 0 WHERE user_id = ? AND role = 'elder'")
        .bind(ids.elder)
        .run();

      expect(
        (
          await svcFor(sessions.elder).handleSlotsCollection(
            jsonReq("/api/gabinete/slots?mine=1", "GET"),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await svcFor(sessions.elder).handleBookingNotes(
            jsonReq(`/api/gabinete/bookings/${elderBooking.id}/notes`, "GET"),
            elderBooking.id,
          )
        ).status,
      ).toBe(403);
      const openForRevokedElder = (await (
        await svcFor(sessions.memberA).handleSlotsCollection(
          jsonReq(`/api/gabinete/slots?pastorId=${ids.elder}`, "GET"),
        )
      ).json()) as OpenSlotItem[];
      expect(openForRevokedElder).toEqual([]);
    } finally {
      await mf.dispose();
    }
  }, 30_000);

  it("garante atomicidade sob disputa de bloqueio/reserva, id vencido, revogação de papel e expiração de sessão em voo", async () => {
    const mf = new Miniflare({
      workers: [
        {
          config: {
            name: "pastoral-office-d1-edge-races",
            compatibilityDate: "2026-12-07",
            manifest: {
              mainModule: "worker.mjs",
              modules: {
                "worker.mjs": {
                  type: "esm",
                  contents: "export default { fetch() { return new Response('ok'); } };",
                },
              },
            },
            env: {
              DB: { type: "d1", name: "website-pastoral-office-edge-test" },
            },
          },
        },
      ],
    });

    try {
      const db = (await mf.getD1Database("DB")) as unknown as D1Database;
      for (const file of [
        "0001_initial.sql",
        "0002_seed.sql",
        "0003_auth_email.sql",
        "0004_editorial_mfa.sql",
        "0005_bulletins.sql",
        "0006_devotionals.sql",
        "0007_pastoral_office.sql",
      ]) {
        const sql = fs.readFileSync(path.join(REPO_ROOT, "migrations", file), "utf8");
        for (const stmt of splitSqlStatements(sql)) {
          await db.prepare(stmt).run();
        }
      }

      const nowMs = Date.UTC(2030, 6, 1, 15, 0, 0);
      const getNow = () => new Date(nowMs);

      const seed = async (id: string, email: string, fullName: string, role: string) => {
        await db.batch([
          db
            .prepare(
              `INSERT INTO users (id, email, password_hash, active, email_verified_at)
               VALUES (?, ?, 'pbkdf2$210000$salt$hash', 1, '2026-01-01T00:00:00.000Z')`,
            )
            .bind(id, email),
          db
            .prepare(
              `INSERT INTO profiles (id, full_name, email, membership_status, active)
               VALUES (?, ?, ?, 'member', 1)`,
            )
            .bind(id, fullName, email),
          db
            .prepare("INSERT INTO user_roles (id, user_id, role, active) VALUES (?, ?, ?, 1)")
            .bind(`role-${id}`, id, role),
          db
            .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(`tok-${id}`, id, nowMs + 86_400_000),
        ]);
        return {
          tokenHash: `tok-${id}`,
          userId: id,
          email,
          expiresAt: nowMs + 86_400_000,
        } satisfies ActiveSessionContext;
      };

      const pastorA = await seed(
        "40000000-0000-4000-8000-000000000001",
        "edge-pa@example.invalid",
        "Pr. Edge A",
        "pastor",
      );
      const pastorB = await seed(
        "40000000-0000-4000-8000-000000000002",
        "edge-pb@example.invalid",
        "Pr. Edge B",
        "pastor",
      );
      const member = await seed(
        "40000000-0000-4000-8000-000000000003",
        "edge-m@example.invalid",
        "Membro Edge",
        "member",
      );
      const visitor = await seed(
        "40000000-0000-4000-8000-000000000004",
        "edge-v@example.invalid",
        "Visitante Edge",
        "visitor",
      );

      const svc = (session: ActiveSessionContext, beforeCommit?: (op: string) => Promise<void>) =>
        createPastoralOfficeService({
          db,
          readSession: async () => session,
          now: getNow,
          beforeCommit,
        });

      const slotsA = (await (
        await svc(pastorA).handleSlotsCollection(
          jsonReq("/api/gabinete/slots", "POST", {
            recifeDate: "2030-07-10",
            startTime: "10:00",
            endTime: "13:00",
            slotDurationMinutes: 60,
            modality: "presencial",
          }),
        )
      ).json()) as PastorSlotItem[];
      const slotsB = (await (
        await svc(pastorB).handleSlotsCollection(
          jsonReq("/api/gabinete/slots", "POST", {
            recifeDate: "2030-07-10",
            startTime: "10:00",
            endTime: "11:00",
            slotDurationMinutes: 60,
            modality: "presencial",
          }),
        )
      ).json()) as PastorSlotItem[];

      // 1) Corrida: reserva concorrente vs encerramento da mesma vaga aberta!
      const barrier = makeBarrier(2);
      const [bookRes, cancelSlotRes] = await Promise.all([
        svc(member, () => barrier()).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", { mode: "self", slotId: slotsA[0].id }),
        ),
        svc(pastorA, () => barrier()).handleSlotItem(
          jsonReq(`/api/gabinete/slots/${slotsA[0].id}`, "DELETE"),
          slotsA[0].id,
        ),
      ]);
      const pair = [bookRes.status, cancelSlotRes.status];
      expect(pair.includes(201) || pair.includes(200)).toBe(true);
      if (bookRes.status === 201) {
        expect(cancelSlotRes.status).toBe(400);
      } else {
        expect(cancelSlotRes.status).toBe(200);
        expect(bookRes.status).toBe(409);
      }

      // 2) ID vencido de reserva cancelada não altera nem bloqueia reserva substituta na mesma vaga!
      const bOld = (await (
        await svc(member).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", { mode: "self", slotId: slotsA[1].id }),
        )
      ).json()) as { id: string };
      expect(
        (
          await svc(member).handleBookingItem(
            jsonReq(`/api/gabinete/bookings/${bOld.id}`, "PATCH", {
              action: "change",
              targetSlotId: null,
              blockSource: false,
            }),
            bOld.id,
          )
        ).status,
      ).toBe(200);
      const bReplacement = (await (
        await svc(visitor).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings", "POST", { mode: "self", slotId: slotsA[1].id }),
        )
      ).json()) as { id: string };
      expect(
        (
          await svc(pastorA).handleBookingItem(
            jsonReq(`/api/gabinete/bookings/${bOld.id}`, "PATCH", {
              action: "change",
              targetSlotId: null,
              blockSource: true,
            }),
            bOld.id,
          )
        ).status,
      ).toBe(400);
      // Remarcação cruzada entre atendentes distintos também é rejeitada!
      expect(
        (
          await svc(visitor).handleBookingItem(
            jsonReq(`/api/gabinete/bookings/${bReplacement.id}`, "PATCH", {
              action: "change",
              targetSlotId: slotsB[0].id,
              blockSource: false,
            }),
            bReplacement.id,
          )
        ).status,
      ).toBe(400);

      // 3) Revogação de papel em voo (durante beforeCommit) aborta gravação de nota e criação de vaga!
      const noteCreated = (await (
        await svc(pastorA).handleBookingNotes(
          jsonReq(`/api/gabinete/bookings/${bReplacement.id}/notes`, "POST", {
            content: "Nota original preservada",
          }),
          bReplacement.id,
        )
      ).json()) as PastoralOfficeNote;

      const revokedMidFlight = await svc(pastorA, async () => {
        await db
          .prepare("UPDATE user_roles SET active = 0 WHERE user_id = ? AND role = 'pastor'")
          .bind(pastorA.userId)
          .run();
      }).handleBookingNotes(
        jsonReq(`/api/gabinete/bookings/${bReplacement.id}/notes`, "POST", {
          noteId: noteCreated.id,
          content: "Edição após revogação em voo",
        }),
        bReplacement.id,
      );
      expect(revokedMidFlight.status).toBe(403);
      const noteRow = await db
        .prepare("SELECT content FROM pastoral_office_notes WHERE id = ?")
        .bind(noteCreated.id)
        .first<{ content: string }>();
      expect(noteRow?.content).toBe("Nota original preservada");

      // Com o atendente revogado, titular ainda pode cancelar sua reserva dentro do prazo, mas não remarcar!
      const visitorMine = (await (
        await svc(visitor).handleBookingsCollection(
          jsonReq("/api/gabinete/bookings?scope=mine", "GET"),
        )
      ).json()) as PastoralOfficeBookingItem[];
      const repItem = visitorMine.find((b) => b.id === bReplacement.id)!;
      expect(repItem.can_cancel).toBe(true);
      expect(repItem.can_reschedule).toBe(false);
      expect(
        (
          await svc(visitor).handleBookingItem(
            jsonReq(`/api/gabinete/bookings/${bReplacement.id}`, "PATCH", {
              action: "change",
              targetSlotId: slotsA[2].id,
              blockSource: false,
            }),
            bReplacement.id,
          )
        ).status,
      ).toBe(400);

      // 4) Expiração/logout de sessão em voo (durante beforeCommit) aborta reserva sem sujar D1!
      const expiredMidFlight = await svc(member, async () => {
        await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(member.tokenHash).run();
      }).handleBookingsCollection(
        jsonReq("/api/gabinete/bookings", "POST", { mode: "self", slotId: slotsB[0].id }),
      );
      expect(expiredMidFlight.status).toBe(401);
      const slotBAfter = await db
        .prepare("SELECT status FROM pastoral_office_slots WHERE id = ?")
        .bind(slotsB[0].id)
        .first<{ status: string }>();
      expect(slotBAfter?.status).toBe("open");
    } finally {
      await mf.dispose();
    }
  }, 30_000);
});
