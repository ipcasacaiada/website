import fs from "node:fs";
import path from "node:path";
import { Miniflare } from "miniflare";
import { describe, expect, it } from "vitest";
import type { ActiveSessionContext } from "@/server/auth";
import { createAdultRecadastroService } from "./service.server";
import type {
  AdultRecadastro,
  CandidateSnapshot,
  ClosedHistoryPage,
  DecisionResult,
  OwnOfficialPerson,
  PastoralDetail,
  PastoralQueuePage,
  RolPersonSearchPage,
} from "./types";

const ORIGIN = "http://localhost:3000";
const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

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

function req(
  pathname: string,
  method: "GET" | "POST" | "PUT" | "PATCH" = "GET",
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

async function runMigrationFile(db: D1Database, filename: string) {
  const sql = fs.readFileSync(path.join(REPO_ROOT, "migrations", filename), "utf8");
  for (const stmt of splitSqlStatements(sql)) {
    await db.prepare(stmt).run();
  }
}

async function seedAccount(
  db: D1Database,
  input: {
    id: string;
    email: string;
    fullName: string;
    membershipStatus?: "visitor" | "membership_pending" | "member" | "inactive";
    roles: Array<{ role: string; scopeType?: string | null; scopeId?: string | null }>;
    tokenHash: string;
    expiresAt: number;
    active?: number;
    verified?: boolean;
  },
) {
  const verifiedAt = input.verified === false ? null : "2026-10-01T12:00:00.000Z";
  await db
    .prepare(
      `INSERT INTO users (id, email, password_hash, active, email_verified_at)
       VALUES (?, ?, 'pbkdf2$1$salt$hash', ?, ?)`,
    )
    .bind(input.id, input.email, input.active ?? 1, verifiedAt)
    .run();
  await db
    .prepare(
      `INSERT INTO profiles (id, full_name, email, membership_status, active)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .bind(
      input.id,
      input.fullName,
      input.email,
      input.membershipStatus ?? "visitor",
      input.active ?? 1,
    )
    .run();
  for (const r of input.roles) {
    await db
      .prepare(
        `INSERT INTO user_roles (id, user_id, role, scope_type, scope_id, active)
         VALUES (?, ?, ?, ?, ?, 1)`,
      )
      .bind(crypto.randomUUID(), input.id, r.role, r.scopeType ?? null, r.scopeId ?? null)
      .run();
  }
  await db
    .prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`)
    .bind(input.tokenHash, input.id, input.expiresAt)
    .run();
}

describe("IPCC-0007 Recadastramento Adulto em Cloudflare D1 real (Miniflare)", () => {
  it("aplica 0008 sobre 0001..0007 com dados prévios, isola homônimos, efetiva em Meus Dados e preserva reabertura", async () => {
    const mf = new Miniflare({
      workers: [
        {
          config: {
            name: "adult-recadastro-d1-test",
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
              DB: { type: "d1", name: "website-recadastro-test-1" },
            },
          },
        },
      ],
    });

    try {
      const db = (await mf.getD1Database("DB")) as unknown as D1Database;

      // 1) Aplica 0001..0007 e insere dados prévios de outros fluxos ANTES de aplicar 0008.
      for (const file of [
        "0001_initial.sql",
        "0002_seed.sql",
        "0003_auth_email.sql",
        "0004_editorial_mfa.sql",
        "0005_bulletins.sql",
        "0006_devotionals.sql",
        "0007_pastoral_office.sql",
      ]) {
        await runMigrationFile(db, file);
      }

      const nowBase = Date.parse("2026-11-10T12:00:00.000Z");
      let currentNowMs = nowBase;
      const futureExp = nowBase + 30 * 24 * 60 * 60 * 1000;

      const memberAId = "10000000-0000-4000-8000-000000000001";
      const memberBId = "10000000-0000-4000-8000-000000000002";
      const pastorId = "10000000-0000-4000-8000-000000000003";
      const elderId = "10000000-0000-4000-8000-000000000004";
      const adminOnlyId = "10000000-0000-4000-8000-000000000005";
      const scopedElderId = "10000000-0000-4000-8000-000000000006";

      await seedAccount(db, {
        id: memberAId,
        email: "maria.a@example.invalid",
        fullName: "Maria Silva Fictícia",
        membershipStatus: "visitor",
        roles: [{ role: "visitor" }],
        tokenHash: "a".repeat(64),
        expiresAt: futureExp,
      });
      await seedAccount(db, {
        id: memberBId,
        email: "maria.b@example.invalid",
        fullName: "Maria Silva Fictícia",
        membershipStatus: "member",
        roles: [{ role: "member" }],
        tokenHash: "b".repeat(64),
        expiresAt: futureExp,
      });
      await seedAccount(db, {
        id: pastorId,
        email: "pastor@example.invalid",
        fullName: "Rev. Paulo Fictício",
        membershipStatus: "member",
        roles: [{ role: "pastor" }],
        tokenHash: "c".repeat(64),
        expiresAt: futureExp,
      });
      await seedAccount(db, {
        id: elderId,
        email: "presbitero@example.invalid",
        fullName: "Pb. Marcos Fictício",
        membershipStatus: "member",
        roles: [{ role: "elder" }],
        tokenHash: "d".repeat(64),
        expiresAt: futureExp,
      });
      await seedAccount(db, {
        id: adminOnlyId,
        email: "admin@example.invalid",
        fullName: "Admin Fictício",
        membershipStatus: "member",
        roles: [{ role: "admin" }, { role: "secretary" }, { role: "deacon" }],
        tokenHash: "e".repeat(64),
        expiresAt: futureExp,
      });
      await seedAccount(db, {
        id: scopedElderId,
        email: "scoped@example.invalid",
        fullName: "Pb. Escopo Local Fictício",
        membershipStatus: "member",
        roles: [
          {
            role: "elder",
            scopeType: "congregation",
            scopeId: "00000000-0000-4000-8000-000000000001",
          },
        ],
        tokenHash: "f".repeat(64),
        expiresAt: futureExp,
      });

      // Dado prévio de outro módulo (Gabinete / política)
      await db
        .prepare("UPDATE pastoral_office_policy SET cutoff_hours = 24 WHERE singleton = 1")
        .run();

      // Aplica migração 0008 sobre base já populada
      await runMigrationFile(db, "0008_adult_recadastro.sql");

      const policyAfter = await db
        .prepare("SELECT cutoff_hours FROM pastoral_office_policy WHERE singleton = 1")
        .first<{ cutoff_hours: number }>();
      expect(policyAfter?.cutoff_hours).toBe(24);

      // Cria dois homônimos institucionais (mesmo nome "Maria Silva Fictícia", nascimentos diferentes)
      const personHomonymA = "20000000-0000-4000-8000-000000000001";
      const personHomonymB = "20000000-0000-4000-8000-000000000002";
      const personInactive = "20000000-0000-4000-8000-000000000003";

      for (const p of [
        { id: personHomonymA, name: "Maria Silva Fictícia", birth: "1985-03-10", status: "ativo" },
        { id: personHomonymB, name: "Maria Silva Fictícia", birth: "1992-07-22", status: "ativo" },
        {
          id: personInactive,
          name: "Carlos Inativo Fictício",
          birth: "1975-01-05",
          status: "inativo",
        },
      ]) {
        await db
          .prepare(
            `INSERT INTO persons (id, full_name, birth_date, created_by) VALUES (?, ?, ?, ?)`,
          )
          .bind(p.id, p.name, p.birth, pastorId)
          .run();
        await db
          .prepare(
            `INSERT INTO person_membership (person_id, status, confirmed_by, confirmed_at)
             VALUES (?, ?, ?, '2026-10-01T12:00:00.000Z')`,
          )
          .bind(p.id, p.status, pastorId)
          .run();
        await db
          .prepare(
            `INSERT INTO person_communicant_status (person_id, official_status) VALUES (?, 'a_conferir')`,
          )
          .bind(p.id)
          .run();
      }
      // Coloca o mesmo CPF de memberA na ficha de personHomonymA para provar que CPF coincidente NÃO libera acesso!
      await db
        .prepare(
          `INSERT INTO person_adult_details (person_id, sex, cpf, mobile, no_phone, full_address, marital_status, children_count)
           VALUES (?, 'Feminino', '52998224725', '81988887777', 0, 'Rua Antiga, 10', 'Solteiro(a)', 0)`,
        )
        .bind(personHomonymA)
        .run();

      const svcFor = (actor: ActiveSessionContext | null) =>
        createAdultRecadastroService({
          db,
          readSession: async () => actor,
          now: () => new Date(currentNowMs),
        });

      const sessA: ActiveSessionContext = {
        tokenHash: "a".repeat(64),
        userId: memberAId,
        email: "maria.a@example.invalid",
        expiresAt: futureExp,
      };
      const sessB: ActiveSessionContext = {
        tokenHash: "b".repeat(64),
        userId: memberBId,
        email: "maria.b@example.invalid",
        expiresAt: futureExp,
      };
      const sessPastor: ActiveSessionContext = {
        tokenHash: "c".repeat(64),
        userId: pastorId,
        email: "pastor@example.invalid",
        expiresAt: futureExp,
      };
      const sessElder: ActiveSessionContext = {
        tokenHash: "d".repeat(64),
        userId: elderId,
        email: "presbitero@example.invalid",
        expiresAt: futureExp,
      };
      const sessAdminOnly: ActiveSessionContext = {
        tokenHash: "e".repeat(64),
        userId: adminOnlyId,
        email: "admin@example.invalid",
        expiresAt: futureExp,
      };
      const sessScopedElder: ActiveSessionContext = {
        tokenHash: "f".repeat(64),
        userId: scopedElderId,
        email: "scoped@example.invalid",
        expiresAt: futureExp,
      };

      // 2) Antes da confirmação pastoral: Meus Dados nega 403 mesmo com nome e CPF coincidentes!
      expect(
        (await svcFor(sessA).handleMyOfficialPerson(req("/api/recadastro/me/official"))).status,
      ).toBe(403);
      expect(
        (await svcFor(sessB).handleMyOfficialPerson(req("/api/recadastro/me/official"))).status,
      ).toBe(403);

      // 3) Papéis não autorizados (membro, admin/secretaria/diácono isolados, presbítero com escopo) negados na conferência
      for (const denied of [sessA, sessB, sessAdminOnly, sessScopedElder]) {
        expect(
          (await svcFor(denied).handlePastoralQueue(req("/api/recadastro/pastoral/queue"))).status,
        ).toBe(403);
        expect(
          (await svcFor(denied).handleClosedHistory(req("/api/recadastro/pastoral/history")))
            .status,
        ).toBe(403);
        expect(
          (await svcFor(denied).handlePersons(req("/api/recadastro/pastoral/persons?search=Maria")))
            .status,
        ).toBe(403);
      }

      // 4) Titular provisório (visitor) salva rascunho parcial, retoma e valida obrigatoriedade
      const save1Res = await svcFor(sessA).handleSaveMyDraft(
        req("/api/recadastro/me/draft", "PUT", {
          expectedVersion: 0,
          payload: {
            fullName: "Maria Silva Fictícia",
            birthDate: null,
            sex: null,
            cpf: null,
            mobile: null,
            noPhone: false,
            fullAddress: null,
            maritalStatus: null,
            childrenCount: null,
          },
        }),
      );
      expect(save1Res.status).toBe(200);
      const save1 = (await save1Res.json()) as { declaration: AdultRecadastro };
      expect(save1.declaration.draftRevision).toBe(1);
      expect(save1.declaration.stage).toBe("draft");

      // Salvar sem mudança é idempotente
      const saveIdempRes = await svcFor(sessA).handleSaveMyDraft(
        req("/api/recadastro/me/draft", "PUT", {
          expectedVersion: 1,
          payload: save1.declaration.draft,
        }),
      );
      expect(
        ((await saveIdempRes.json()) as { declaration: AdultRecadastro }).declaration.draftRevision,
      ).toBe(1);

      // Envio incompleto é rejeitado com 400
      const badSubmitRes = await svcFor(sessA).handleSubmitMyDeclaration(
        req("/api/recadastro/me/submit", "POST", { expectedVersion: 1 }),
      );
      expect(badSubmitRes.status).toBe(400);

      // Completa e envia v1
      const save2Res = await svcFor(sessA).handleSaveMyDraft(
        req("/api/recadastro/me/draft", "PUT", {
          expectedVersion: 1,
          payload: {
            fullName: "Maria Silva Fictícia",
            birthDate: "1985-03-10",
            sex: "Feminino",
            cpf: "529.982.247-25",
            mobile: "(81) 99911-2233",
            noPhone: false,
            fullAddress: "Rua Nova Provisória, 100",
            maritalStatus: "Casado(a)",
            childrenCount: 2,
          },
        }),
      );
      expect(save2Res.status).toBe(200);
      const save2 = (await save2Res.json()) as { declaration: AdultRecadastro };
      expect(save2.declaration.draftRevision).toBe(2);

      const submit1Res = await svcFor(sessA).handleSubmitMyDeclaration(
        req("/api/recadastro/me/submit", "POST", { expectedVersion: 2 }),
      );
      expect(submit1Res.status).toBe(200);
      const submit1 = (await submit1Res.json()) as { declaration: AdultRecadastro };
      expect(submit1.declaration.stage).toBe("submitted");
      expect(submit1.declaration.latestSubmission?.submissionNumber).toBe(1);
      expect(submit1.declaration.firstSubmittedAt).toBe("2026-11-10T12:00:00.000Z");
      expect(submit1.declaration.dueAt).toBe("2027-01-09T12:00:00.000Z");
      expect(submit1.declaration.conference?.status).toBe("aguardando_conferencia");

      // Outra conta (memberB, mesmo nome!) não enxerga a declaração de memberA
      const readB = (await (
        await svcFor(sessB).handleMyDeclaration(req("/api/recadastro/me"))
      ).json()) as {
        declaration: AdultRecadastro | null;
      };
      expect(readB.declaration).toBeNull();

      // Envio provisório NÃO altera Meus Dados nem promove perfil/papel
      expect(
        (await svcFor(sessA).handleMyOfficialPerson(req("/api/recadastro/me/official"))).status,
      ).toBe(403);
      const profileA = await db
        .prepare("SELECT membership_status FROM profiles WHERE id = ?")
        .bind(memberAId)
        .first<{ membership_status: string }>();
      expect(profileA?.membership_status).toBe("visitor");

      // 5) Pastor consulta fila, assume e pede ajuste; presbítero sem atribuição não pode alterar andamento
      const queueRes = await svcFor(sessPastor).handlePastoralQueue(
        req("/api/recadastro/pastoral/queue"),
      );
      expect(queueRes.status).toBe(200);
      const queue = (await queueRes.json()) as PastoralQueuePage;
      expect(queue.total).toBe(1);
      const declId = queue.items[0].declarationId;

      const assignRes = await svcFor(sessPastor).handlePastoralAssign(
        req(`/api/recadastro/pastoral/declarations/${declId}/assign`, "POST", {
          assigneeAccountId: null,
          expectedRevision: 0,
        }),
        declId,
      );
      expect(assignRes.status).toBe(200);

      // Presbítero NÃO atribuído recebe 403 ao tentar mudar andamento
      const elderDeniedPending = await svcFor(sessElder).handlePastoralPending(
        req(`/api/recadastro/pastoral/declarations/${declId}/pending`, "POST", {
          cycleId: queue.items[0].cycleId,
          submissionId: queue.items[0].latestSubmissionId,
          expectedStateRevision: 1,
          expectedAssignmentRevision: 1,
          status: "ajuste_solicitado",
        }),
        declId,
      );
      expect(elderDeniedPending.status).toBe(403);

      // Pastor atribuído solicita ajuste
      const pendingRes = await svcFor(sessPastor).handlePastoralPending(
        req(`/api/recadastro/pastoral/declarations/${declId}/pending`, "POST", {
          cycleId: queue.items[0].cycleId,
          submissionId: queue.items[0].latestSubmissionId,
          expectedStateRevision: 1,
          expectedAssignmentRevision: 1,
          status: "ajuste_solicitado",
        }),
        declId,
      );
      expect(pendingRes.status).toBe(200);

      // 6) Revisão espontânea após envio: rascunho não aparece no detalhe pastoral até reenvio,
      // e reenvio preserva firstSubmittedAt e prazo de 60 dias!
      currentNowMs = nowBase + 3 * 24 * 60 * 60 * 1000;
      const revSaveRes = await svcFor(sessA).handleSaveMyDraft(
        req("/api/recadastro/me/draft", "PUT", {
          expectedVersion: 2,
          payload: {
            ...submit1.declaration.draft,
            fullAddress: "Rua Atualizada V2, 200",
          },
        }),
      );
      expect(revSaveRes.status).toBe(200);
      const revSave = (await revSaveRes.json()) as { declaration: AdultRecadastro };
      expect(revSave.declaration.stage).toBe("revision_draft");

      // Detalhe pastoral ainda mostra v1 (NÃO vaza rascunho não enviado)
      const detailBeforeResubmit = (await (
        await svcFor(sessPastor).handlePastoralDetail(
          req(`/api/recadastro/pastoral/declarations/${declId}`),
          declId,
        )
      ).json()) as PastoralDetail;
      expect(detailBeforeResubmit.submission.fields.fullAddress).toBe("Rua Nova Provisória, 100");

      // Reenvio cria v2 e retorna ciclo para aguardando_conferencia preservando prazo original
      const submit2Res = await svcFor(sessA).handleSubmitMyDeclaration(
        req("/api/recadastro/me/submit", "POST", { expectedVersion: 3 }),
      );
      expect(submit2Res.status).toBe(200);
      const submit2 = (await submit2Res.json()) as { declaration: AdultRecadastro };
      expect(submit2.declaration.latestSubmission?.submissionNumber).toBe(2);
      expect(submit2.declaration.firstSubmittedAt).toBe("2026-11-10T12:00:00.000Z");
      expect(submit2.declaration.dueAt).toBe("2027-01-09T12:00:00.000Z");
      expect(submit2.declaration.conference?.status).toBe("aguardando_conferencia");

      // 7) Pastor busca homônimos, verifica ambos listados com datas distintas, e valida criação em passo separado
      const personsSearch = (await (
        await svcFor(sessPastor).handlePersons(req("/api/recadastro/pastoral/persons?search=Maria"))
      ).json()) as RolPersonSearchPage;
      expect(personsSearch.total).toBe(2);
      expect(personsSearch.items.map((p) => p.birthDate).sort()).toEqual([
        "1985-03-10",
        "1992-07-22",
      ]);

      // Passo separado de criação de Pessoa ausente (idempotente por operationId, nasce a_conferir)
      const createOpId = crypto.randomUUID();
      const created1 = await svcFor(sessPastor).handlePersons(
        req("/api/recadastro/pastoral/persons", "POST", {
          operationId: createOpId,
          fullName: "Pessoa Nova Separada Fictícia",
          birthDate: "1988-02-02",
        }),
      );
      expect(created1.status).toBe(201);
      const created1Body = (await created1.json()) as { personId: string; replayed: boolean };
      expect(created1Body.replayed).toBe(false);
      const created2 = await svcFor(sessPastor).handlePersons(
        req("/api/recadastro/pastoral/persons", "POST", {
          operationId: createOpId,
          fullName: "Pessoa Nova Separada Fictícia",
          birthDate: "1988-02-02",
        }),
      );
      expect(created2.status).toBe(200);
      expect((await created2.json()) as { personId: string; replayed: boolean }).toEqual({
        operationId: createOpId,
        personId: created1Body.personId,
        replayed: true,
      });

      const changedAttempt = await svcFor(sessPastor).handlePersons(
        req("/api/recadastro/pastoral/persons", "POST", {
          operationId: createOpId,
          fullName: "Outra Pessoa Fictícia",
          birthDate: "1988-02-02",
        }),
      );
      expect(changedAttempt.status).toBe(409);
      const membershipPath = `/api/recadastro/pastoral/persons/${created1Body.personId}/membership`;
      const updateStatus = (session: ActiveSessionContext, status: string) =>
        svcFor(session).handleUpdatePersonMembership(
          req(membershipPath, "PATCH", { membershipStatus: status, expectedRevision: 0 }),
          created1Body.personId,
        );
      expect((await updateStatus(sessAdminOnly, "ativo")).status).toBe(403);
      const membershipRace = await Promise.all([
        updateStatus(sessPastor, "ativo"),
        updateStatus(sessElder, "inativo"),
      ]);
      expect(membershipRace.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(
        await db
          .prepare(
            "SELECT COUNT(*) AS n FROM audit_logs WHERE action='person_membership.updated' AND entity_id=?",
          )
          .bind(created1Body.personId)
          .first("n"),
      ).toBe(1);
      expect(
        await db
          .prepare("SELECT COUNT(*) AS n FROM person_account_links WHERE person_id=?")
          .bind(created1Body.personId)
          .first("n"),
      ).toBe(0);

      // 8) Recusa fechar como membro ativo para Pessoa inativa (não promove automaticamente!)
      const detailV2 = (await (
        await svcFor(sessPastor).handlePastoralDetail(
          req(`/api/recadastro/pastoral/declarations/${declId}`),
          declId,
        )
      ).json()) as PastoralDetail;

      const snapInactive = (await (
        await svcFor(sessPastor).handleCandidateSnapshot(
          req(`/api/recadastro/pastoral/declarations/${declId}/snapshot`, "POST", {
            cycleId: detailV2.conference.cycleId,
            submissionId: detailV2.submission.id,
            expectedStateRevision: detailV2.conference.stateRevision,
            expectedAssignmentRevision: detailV2.assignment.revision,
            personId: personInactive,
          }),
          declId,
        )
      ).json()) as CandidateSnapshot;

      const rejectInactiveAsMember = await svcFor(sessPastor).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
          cycleId: detailV2.conference.cycleId,
          submissionId: detailV2.submission.id,
          expectedStateRevision: detailV2.conference.stateRevision,
          expectedAssignmentRevision: detailV2.assignment.revision,
          personId: personInactive,
          result: "fechado_como_membro",
          identityMethod: "personal_recognition",
          exceptions: {},
          linkAccount: false,
          examinedToken: snapInactive.examinedToken,
        }),
        declId,
      );
      expect(rejectInactiveAsMember.status).toBe(400);

      // 9) Pastor examina o homônimo CORRETO (personHomonymA) e conclui com exceção motivada em estado civil + linkAccount=true
      const snapA = (await (
        await svcFor(sessPastor).handleCandidateSnapshot(
          req(`/api/recadastro/pastoral/declarations/${declId}/snapshot`, "POST", {
            cycleId: detailV2.conference.cycleId,
            submissionId: detailV2.submission.id,
            expectedStateRevision: detailV2.conference.stateRevision,
            expectedAssignmentRevision: detailV2.assignment.revision,
            personId: personHomonymA,
          }),
          declId,
        )
      ).json()) as CandidateSnapshot;
      expect(snapA.examinedToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

      const concludePayload = {
        cycleId: detailV2.conference.cycleId,
        submissionId: detailV2.submission.id,
        expectedStateRevision: detailV2.conference.stateRevision,
        expectedAssignmentRevision: detailV2.assignment.revision,
        personId: personHomonymA,
        result: "fechado_como_membro",
        identityMethod: "document_checked",
        exceptions: { marital_status: "Certidão pendente de conferência presencial" },
        linkAccount: true,
        examinedToken: snapA.examinedToken,
      };
      const concludeRes = await svcFor(sessPastor).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", concludePayload),
        declId,
      );
      expect(concludeRes.status).toBe(200);
      const decided = (await concludeRes.json()) as DecisionResult;
      expect(decided.changed).toBe(true);
      expect(decided.status).toBe("fechado_como_membro");
      expect(decided.notice).toBe("email_pending");

      // Replay idempotente exato retorna changed=false; comando diferente retorna 409!
      const replayRes = await svcFor(sessPastor).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", concludePayload),
        declId,
      );
      expect(replayRes.status).toBe(200);
      expect(((await replayRes.json()) as DecisionResult).changed).toBe(false);

      const differentReplay = await svcFor(sessPastor).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
          ...concludePayload,
          result: "fechado_nao_efetivado",
        }),
        declId,
      );
      expect(differentReplay.status).toBe(409);

      // 10) SOMENTE AGORA Meus Dados de memberA reflete a ficha atualizada; homônimo B e memberB intactos/negados!
      const ownARes = await svcFor(sessA).handleMyOfficialPerson(
        req("/api/recadastro/me/official"),
      );
      expect(ownARes.status).toBe(200);
      const ownA = ((await ownARes.json()) as { person: OwnOfficialPerson }).person;
      expect(ownA.personId).toBe(personHomonymA);
      expect(ownA.details.fullAddress).toBe("Rua Atualizada V2, 200");
      expect(ownA.details.mobile).toBe("81999112233");
      expect(ownA.details.childrenCount).toBe(2);
      // Exceção pastoral preservou o estado civil anterior da ficha!
      expect(ownA.details.maritalStatus).toBe("Solteiro(a)");

      // memberB (homônimo!) segue sem acesso (403) e personHomonymB não foi alterado!
      expect(
        (await svcFor(sessB).handleMyOfficialPerson(req("/api/recadastro/me/official"))).status,
      ).toBe(403);
      const detailsHomonymB = await db
        .prepare("SELECT * FROM person_adult_details WHERE person_id = ?")
        .bind(personHomonymB)
        .first();
      expect(detailsHomonymB).toBeNull();

      // Aviso D36 existe apenas para memberA
      const noticesA = (await (
        await svcFor(sessA).handleNotices(req("/api/recadastro/notices"))
      ).json()) as {
        items: Array<{ title: string }>;
      };
      const noticesB = (await (
        await svcFor(sessB).handleNotices(req("/api/recadastro/notices"))
      ).json()) as {
        items: Array<{ title: string }>;
      };
      expect(noticesA.items).toHaveLength(1);
      expect(noticesB.items).toHaveLength(0);

      // Ciclo fechado bloqueia edição/envio do titular
      expect(
        (
          await svcFor(sessA).handleSaveMyDraft(
            req("/api/recadastro/me/draft", "PUT", {
              expectedVersion: 3,
              payload: { ...submit2.declaration.draft, fullAddress: "Bloqueado" },
            }),
          )
        ).status,
      ).toBe(409);

      // 11) Histórico fechado privado e reabertura pastoral por presbítero global ativo
      const historyRes = await svcFor(sessElder).handleClosedHistory(
        req("/api/recadastro/pastoral/history?search=Maria"),
      );
      expect(historyRes.status).toBe(200);
      const history = (await historyRes.json()) as ClosedHistoryPage;
      expect(history.total).toBe(1);
      expect(history.items[0].personName).toBe("Maria Silva Fictícia");
      expect(Object.keys(history.items[0]).sort()).toEqual([
        "cycleId",
        "cycleNumber",
        "decidedAt",
        "decisionId",
        "declarationId",
        "personId",
        "personName",
        "result",
      ]);

      const reopenRes = await svcFor(sessElder).handleReopenConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/reopen`, "POST", {
          closedCycleId: decided.cycleId,
          expectedStateRevision: decided.stateRevision,
        }),
        declId,
      );
      expect(reopenRes.status).toBe(200);

      // Após reabertura, membro volta a poder corrigir mantendo prazo original de 60 dias
      const myAfterReopen = (await (
        await svcFor(sessA).handleMyDeclaration(req("/api/recadastro/me"))
      ).json()) as {
        declaration: AdultRecadastro;
      };
      expect(myAfterReopen.declaration.conference?.canSaveSubmit).toBe(true);
      expect(myAfterReopen.declaration.conference?.status).toBe("aguardando_conferencia");
      expect(myAfterReopen.declaration.firstSubmittedAt).toBe("2026-11-10T12:00:00.000Z");
    } finally {
      await mf.dispose();
    }
  });

  it("rejeita corridas reais em D1: primeiro rascunho concorrente, envio obsoleto, ficha alterada, revogação, dupla decisão e sessão expirada em voo", async () => {
    const mf = new Miniflare({
      workers: [
        {
          config: {
            name: "adult-recadastro-concurrency-test",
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
              DB: { type: "d1", name: "website-recadastro-test-2" },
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
        "0008_adult_recadastro.sql",
      ]) {
        await runMigrationFile(db, file);
      }

      let nowMs = Date.parse("2026-12-10T12:00:00.000Z");
      const exp = nowMs + 3600_000;

      const memberId = "30000000-0000-4000-8000-000000000001";
      const pastor1Id = "30000000-0000-4000-8000-000000000002";
      const pastor2Id = "30000000-0000-4000-8000-000000000003";
      const personId = "40000000-0000-4000-8000-000000000001";

      await seedAccount(db, {
        id: memberId,
        email: "membro.race@example.invalid",
        fullName: "Membro Corrida Fictício",
        roles: [{ role: "member" }],
        tokenHash: "1".repeat(64),
        expiresAt: exp,
      });
      await seedAccount(db, {
        id: pastor1Id,
        email: "pastor1.race@example.invalid",
        fullName: "Pastor Um Fictício",
        roles: [{ role: "pastor" }],
        tokenHash: "2".repeat(64),
        expiresAt: exp,
      });
      await seedAccount(db, {
        id: pastor2Id,
        email: "pastor2.race@example.invalid",
        fullName: "Pastor Dois Fictício",
        roles: [{ role: "elder" }],
        tokenHash: "3".repeat(64),
        expiresAt: exp,
      });

      await db
        .prepare(`INSERT INTO persons (id, full_name, birth_date, created_by) VALUES (?, ?, ?, ?)`)
        .bind(personId, "Membro Corrida Fictício", "1980-05-05", pastor1Id)
        .run();
      await db
        .prepare(
          `INSERT INTO person_membership (person_id, status, confirmed_by, confirmed_at)
           VALUES (?, 'ativo', ?, '2026-10-01T12:00:00.000Z')`,
        )
        .bind(personId, pastor1Id)
        .run();
      await db
        .prepare(
          `INSERT INTO person_communicant_status (person_id, official_status) VALUES (?, 'a_conferir')`,
        )
        .bind(personId)
        .run();

      const sessMember: ActiveSessionContext = {
        tokenHash: "1".repeat(64),
        userId: memberId,
        email: "membro.race@example.invalid",
        expiresAt: exp,
      };
      const sessP1: ActiveSessionContext = {
        tokenHash: "2".repeat(64),
        userId: pastor1Id,
        email: "pastor1.race@example.invalid",
        expiresAt: exp,
      };
      const sessP2: ActiveSessionContext = {
        tokenHash: "3".repeat(64),
        userId: pastor2Id,
        email: "pastor2.race@example.invalid",
        expiresAt: exp,
      };

      // 1) Corrida de primeira gravação de rascunho: exatamente 1 vence, 1 recebe 409
      const firstSaveBarrier = makeBarrier(2);
      const validPayload = {
        fullName: "Membro Corrida Fictício",
        birthDate: "1980-05-05",
        sex: "Masculino",
        cpf: null,
        mobile: "81999001122",
        noPhone: false,
        fullAddress: "Rua Corrida, 1",
        maritalStatus: "Casado(a)",
        childrenCount: 1,
      };
      const svcMemberRace = () =>
        createAdultRecadastroService({
          db,
          readSession: async () => sessMember,
          now: () => new Date(nowMs),
          beforeCommit: async (op) => {
            if (op === "saveFirstDraft") await firstSaveBarrier();
          },
        });
      const [fs1, fs2] = await Promise.all([
        svcMemberRace().handleSaveMyDraft(
          req("/api/recadastro/me/draft", "PUT", { expectedVersion: 0, payload: validPayload }),
        ),
        svcMemberRace().handleSaveMyDraft(
          req("/api/recadastro/me/draft", "PUT", { expectedVersion: 0, payload: validPayload }),
        ),
      ]);
      expect([fs1.status, fs2.status].sort()).toEqual([200, 409]);

      // Envia v1
      const svcMember = createAdultRecadastroService({
        db,
        readSession: async () => sessMember,
        now: () => new Date(nowMs),
      });
      const sub1 = (await (
        await svcMember.handleSubmitMyDeclaration(
          req("/api/recadastro/me/submit", "POST", { expectedVersion: 1 }),
        )
      ).json()) as { declaration: AdultRecadastro };
      const declId = sub1.declaration.id;

      // 2) Corrida de atribuição entre Pastor 1 e Pastor 2: 1 vence (200), 1 recebe 409
      const assignBarrier = makeBarrier(2);
      const [as1, as2] = await Promise.all([
        createAdultRecadastroService({
          db,
          readSession: async () => sessP1,
          now: () => new Date(nowMs),
          beforeCommit: async (op) => {
            if (op === "assignPastoral") await assignBarrier();
          },
        }).handlePastoralAssign(
          req(`/api/recadastro/pastoral/declarations/${declId}/assign`, "POST", {
            assigneeAccountId: null,
            expectedRevision: 0,
          }),
          declId,
        ),
        createAdultRecadastroService({
          db,
          readSession: async () => sessP2,
          now: () => new Date(nowMs),
          beforeCommit: async (op) => {
            if (op === "assignPastoral") await assignBarrier();
          },
        }).handlePastoralAssign(
          req(`/api/recadastro/pastoral/declarations/${declId}/assign`, "POST", {
            assigneeAccountId: null,
            expectedRevision: 0,
          }),
          declId,
        ),
      ]);
      expect([as1.status, as2.status].sort()).toEqual([200, 409]);

      // Garante atribuição com Pastor 1 para os testes seguintes
      const svcP1 = createAdultRecadastroService({
        db,
        readSession: async () => sessP1,
        now: () => new Date(nowMs),
      });
      if (as2.status === 200) {
        const takeRes = await svcP1.handlePastoralAssign(
          req(`/api/recadastro/pastoral/declarations/${declId}/assign`, "POST", {
            assigneeAccountId: null,
            expectedRevision: 1,
          }),
          declId,
        );
        expect(takeRes.status).toBe(200);
      }

      const detail1 = (await (
        await svcP1.handlePastoralDetail(
          req(`/api/recadastro/pastoral/declarations/${declId}`),
          declId,
        )
      ).json()) as PastoralDetail;

      const snap1 = (await (
        await svcP1.handleCandidateSnapshot(
          req(`/api/recadastro/pastoral/declarations/${declId}/snapshot`, "POST", {
            cycleId: detail1.conference.cycleId,
            submissionId: detail1.submission.id,
            expectedStateRevision: detail1.conference.stateRevision,
            expectedAssignmentRevision: detail1.assignment.revision,
            personId,
          }),
          declId,
        )
      ).json()) as CandidateSnapshot;

      // 3) Atualização obsoleta em voo: membro envia v2 enquanto conclusão de v1 está em voo -> 409 sem escrita parcial
      const staleSubRes = await createAdultRecadastroService({
        db,
        readSession: async () => sessP1,
        now: () => new Date(nowMs),
        beforeCommit: async (op) => {
          if (op === "concludeConference") {
            await svcMember.handleSaveMyDraft(
              req("/api/recadastro/me/draft", "PUT", {
                expectedVersion: 1,
                payload: { ...validPayload, fullAddress: "Rua Corrida V2, 2" },
              }),
            );
            await svcMember.handleSubmitMyDeclaration(
              req("/api/recadastro/me/submit", "POST", { expectedVersion: 2 }),
            );
          }
        },
      }).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
          cycleId: detail1.conference.cycleId,
          submissionId: detail1.submission.id,
          expectedStateRevision: detail1.conference.stateRevision,
          expectedAssignmentRevision: detail1.assignment.revision,
          personId,
          result: "fechado_como_membro",
          identityMethod: "personal_recognition",
          exceptions: {},
          linkAccount: true,
          examinedToken: snap1.examinedToken,
        }),
        declId,
      );
      expect(staleSubRes.status).toBe(409);
      expect(
        await db
          .prepare("SELECT COUNT(*) AS n FROM adult_conference_decisions")
          .first<{ n: number }>(),
      ).toEqual({ n: 0 });
      expect(
        await db.prepare("SELECT COUNT(*) AS n FROM person_account_links").first<{ n: number }>(),
      ).toEqual({ n: 0 });

      // Examina v2
      const detail2 = (await (
        await svcP1.handlePastoralDetail(
          req(`/api/recadastro/pastoral/declarations/${declId}`),
          declId,
        )
      ).json()) as PastoralDetail;

      const snap2 = (await (
        await svcP1.handleCandidateSnapshot(
          req(`/api/recadastro/pastoral/declarations/${declId}/snapshot`, "POST", {
            cycleId: detail2.conference.cycleId,
            submissionId: detail2.submission.id,
            expectedStateRevision: detail2.conference.stateRevision,
            expectedAssignmentRevision: detail2.assignment.revision,
            personId,
          }),
          declId,
        )
      ).json()) as CandidateSnapshot;

      // 4) Ficha institucional alterada em voo -> trigger aborta com 409 (ERR_SNAPSHOT_STALE)
      const stalePersonRes = await createAdultRecadastroService({
        db,
        readSession: async () => sessP1,
        now: () => new Date(nowMs),
        beforeCommit: async (op) => {
          if (op === "concludeConference") {
            await db
              .prepare(`UPDATE persons SET full_name = 'Membro Alterado em Voo' WHERE id = ?`)
              .bind(personId)
              .run();
          }
        },
      }).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
          cycleId: detail2.conference.cycleId,
          submissionId: detail2.submission.id,
          expectedStateRevision: detail2.conference.stateRevision,
          expectedAssignmentRevision: detail2.assignment.revision,
          personId,
          result: "fechado_como_membro",
          identityMethod: "personal_recognition",
          exceptions: {},
          linkAccount: true,
          examinedToken: snap2.examinedToken,
        }),
        declId,
      );
      expect(stalePersonRes.status).toBe(409);
      expect(
        await db
          .prepare("SELECT COUNT(*) AS n FROM adult_conference_decisions")
          .first<{ n: number }>(),
      ).toEqual({ n: 0 });

      // Reexamina ficha atualizada
      const snap3 = (await (
        await svcP1.handleCandidateSnapshot(
          req(`/api/recadastro/pastoral/declarations/${declId}/snapshot`, "POST", {
            cycleId: detail2.conference.cycleId,
            submissionId: detail2.submission.id,
            expectedStateRevision: detail2.conference.stateRevision,
            expectedAssignmentRevision: detail2.assignment.revision,
            personId,
          }),
          declId,
        )
      ).json()) as CandidateSnapshot;

      // 5) Revogação do papel pastoral em voo -> 403 sem escrita parcial
      const revokedRoleRes = await createAdultRecadastroService({
        db,
        readSession: async () => sessP1,
        now: () => new Date(nowMs),
        beforeCommit: async (op) => {
          if (op === "concludeConference") {
            await db
              .prepare(`UPDATE user_roles SET active = 0 WHERE user_id = ?`)
              .bind(pastor1Id)
              .run();
          }
        },
      }).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
          cycleId: detail2.conference.cycleId,
          submissionId: detail2.submission.id,
          expectedStateRevision: detail2.conference.stateRevision,
          expectedAssignmentRevision: detail2.assignment.revision,
          personId,
          result: "fechado_como_membro",
          identityMethod: "personal_recognition",
          exceptions: {},
          linkAccount: true,
          examinedToken: snap3.examinedToken,
        }),
        declId,
      );
      expect(revokedRoleRes.status).toBe(403);
      expect(
        await db
          .prepare("SELECT COUNT(*) AS n FROM adult_conference_decisions")
          .first<{ n: number }>(),
      ).toEqual({ n: 0 });

      // Restaura papel de Pastor 1 e testa expiração de sessão em voo -> 401 sem escrita parcial
      await db.prepare(`UPDATE user_roles SET active = 1 WHERE user_id = ?`).bind(pastor1Id).run();

      const expiredSessionRes = await createAdultRecadastroService({
        db,
        readSession: async () => sessP1,
        now: () => new Date(nowMs),
        beforeCommit: async (op) => {
          if (op === "concludeConference") {
            await db
              .prepare(`DELETE FROM sessions WHERE token_hash = ?`)
              .bind(sessP1.tokenHash)
              .run();
          }
        },
      }).handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
          cycleId: detail2.conference.cycleId,
          submissionId: detail2.submission.id,
          expectedStateRevision: detail2.conference.stateRevision,
          expectedAssignmentRevision: detail2.assignment.revision,
          personId,
          result: "fechado_como_membro",
          identityMethod: "personal_recognition",
          exceptions: {},
          linkAccount: true,
          examinedToken: snap3.examinedToken,
        }),
        declId,
      );
      expect(expiredSessionRes.status).toBe(401);
      expect(
        await db
          .prepare("SELECT COUNT(*) AS n FROM adult_conference_decisions")
          .first<{ n: number }>(),
      ).toEqual({ n: 0 });

      // Restaura sessão e testa expiração do snapshot (> 15 min) -> 409
      await db
        .prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`)
        .bind(sessP1.tokenHash, pastor1Id, exp)
        .run();
      nowMs += 16 * 60 * 1000;
      const expiredTokenRes = await svcP1.handleConcludeConference(
        req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
          cycleId: detail2.conference.cycleId,
          submissionId: detail2.submission.id,
          expectedStateRevision: detail2.conference.stateRevision,
          expectedAssignmentRevision: detail2.assignment.revision,
          personId,
          result: "fechado_como_membro",
          identityMethod: "personal_recognition",
          exceptions: {},
          linkAccount: true,
          examinedToken: snap3.examinedToken,
        }),
        declId,
      );
      expect(expiredTokenRes.status).toBe(409);

      // 6) Dupla decisão concorrente com dois snapshots válidos -> exatamente 1 vence (200), 1 recebe 409
      const snap4 = (await (
        await svcP1.handleCandidateSnapshot(
          req(`/api/recadastro/pastoral/declarations/${declId}/snapshot`, "POST", {
            cycleId: detail2.conference.cycleId,
            submissionId: detail2.submission.id,
            expectedStateRevision: detail2.conference.stateRevision,
            expectedAssignmentRevision: detail2.assignment.revision,
            personId,
          }),
          declId,
        )
      ).json()) as CandidateSnapshot;
      const snap5 = (await (
        await svcP1.handleCandidateSnapshot(
          req(`/api/recadastro/pastoral/declarations/${declId}/snapshot`, "POST", {
            cycleId: detail2.conference.cycleId,
            submissionId: detail2.submission.id,
            expectedStateRevision: detail2.conference.stateRevision,
            expectedAssignmentRevision: detail2.assignment.revision,
            personId,
          }),
          declId,
        )
      ).json()) as CandidateSnapshot;

      const decideBarrier = makeBarrier(2);
      const svcConcludeRace = () =>
        createAdultRecadastroService({
          db,
          readSession: async () => sessP1,
          now: () => new Date(nowMs),
          beforeCommit: async (op) => {
            if (op === "concludeConference") await decideBarrier();
          },
        });
      const [d1, d2] = await Promise.all([
        svcConcludeRace().handleConcludeConference(
          req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
            cycleId: detail2.conference.cycleId,
            submissionId: detail2.submission.id,
            expectedStateRevision: detail2.conference.stateRevision,
            expectedAssignmentRevision: detail2.assignment.revision,
            personId,
            result: "fechado_como_membro",
            identityMethod: "personal_recognition",
            exceptions: {},
            linkAccount: true,
            examinedToken: snap4.examinedToken,
          }),
          declId,
        ),
        svcConcludeRace().handleConcludeConference(
          req(`/api/recadastro/pastoral/declarations/${declId}/conclude`, "POST", {
            cycleId: detail2.conference.cycleId,
            submissionId: detail2.submission.id,
            expectedStateRevision: detail2.conference.stateRevision,
            expectedAssignmentRevision: detail2.assignment.revision,
            personId,
            result: "fechado_nao_efetivado",
            identityMethod: "document_checked",
            exceptions: {},
            linkAccount: false,
            examinedToken: snap5.examinedToken,
          }),
          declId,
        ),
      ]);
      expect([d1.status, d2.status].sort()).toEqual([200, 409]);
      expect(
        await db
          .prepare("SELECT COUNT(*) AS n FROM adult_conference_decisions")
          .first<{ n: number }>(),
      ).toEqual({ n: 1 });
    } finally {
      await mf.dispose();
    }
  });
});
