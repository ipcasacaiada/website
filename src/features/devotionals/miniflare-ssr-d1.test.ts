import fs from "node:fs";
import path from "node:path";
import { Miniflare } from "miniflare";
import { describe, expect, it } from "vitest";
import { createBulletinService, createR2BulletinStore } from "@/features/bulletins/service.server";
import type { ActiveSessionContext } from "@/server/auth";
import {
  checkBulletinEditorAccess,
  checkPastoralEditorAccess,
  startEditorialMfaEnrollment,
  verifyEditorialMfa,
} from "@/server/editorial-mfa/core";
import { decodeBase32, generateTotp } from "@/server/editorial-mfa/totp";
import { defaultLibraryQuery } from "./library-query";
import type { EditorDevotionalDocument } from "./model";
import { createDevotionalService } from "./service.server";

const ORIGIN = "http://localhost:3000";
const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");
const TEST_KEY = "9f3a6c1e8b4d2057a1c3e5f7091b2d4f6a8c0e123456789abcdef0123456789a";

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((chunk) =>
      chunk
        .split(/\r?\n/)
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter((chunk) => chunk.length > 0 && !/^PRAGMA\b/i.test(chunk));
}

describe("Devocionais + Editorial MFA + Boletins isolation in real Cloudflare D1 (Miniflare)", () => {
  it("runs migrations 0001..0006, isolates elder from bulletins, and executes full devotional lifecycle", async () => {
    const mf = new Miniflare({
      workers: [
        {
          config: {
            name: "devotionals-d1-test",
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
              DB: { type: "d1", name: "website-devotionals-test" },
              BULLETINS_BUCKET: { type: "r2", name: "ipcc-bulletins-regression-test" },
            },
          },
        },
      ],
    });

    try {
      const db = (await mf.getD1Database("DB")) as unknown as D1Database;
      const bucket = (await mf.getR2Bucket("BULLETINS_BUCKET")) as unknown as R2Bucket;

      for (const file of [
        "0001_initial.sql",
        "0002_seed.sql",
        "0003_auth_email.sql",
        "0004_editorial_mfa.sql",
        "0005_bulletins.sql",
        "0006_devotionals.sql",
      ]) {
        const sql = fs.readFileSync(path.join(REPO_ROOT, "migrations", file), "utf8");
        for (const stmt of splitSqlStatements(sql)) {
          await db.prepare(stmt).run();
        }
      }

      const nowMs = Date.UTC(2026, 11, 10, 18, 0, 0);
      const pastorId = "10000000-0000-4000-8000-000000000001";
      const elderId = "10000000-0000-4000-8000-000000000002";
      const commId = "10000000-0000-4000-8000-000000000003";

      const seedAccount = async (id: string, email: string, role: string, assignInst = false) => {
        const stmts = [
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
            .bind(id, `Conta ${role}`, email),
          db
            .prepare("INSERT INTO user_roles (id, user_id, role, active) VALUES (?, ?, ?, 1)")
            .bind(`role-${id}`, id, role),
          db
            .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(`tok-${id}`, id, nowMs + 86_400_000),
        ];
        if (assignInst) {
          stmts.push(
            db
              .prepare(
                `INSERT INTO editorial_assignments (user_id, section, active, granted_by, revoked_at)
                 VALUES (?, 'institucional', 1, ?, NULL)`,
              )
              .bind(id, id),
          );
        }
        await db.batch(stmts);
        return {
          tokenHash: `tok-${id}`,
          userId: id,
          email,
          expiresAt: nowMs + 86_400_000,
        } satisfies ActiveSessionContext;
      };

      const pastorSession = await seedAccount(pastorId, "mf-pastor@example.invalid", "pastor");
      const elderSession = await seedAccount(elderId, "mf-elder@example.invalid", "elder");
      const commSession = await seedAccount(
        commId,
        "mf-comm@example.invalid",
        "communication",
        true,
      );

      // Enrolar + verificar TOTP para presbítero (pastoral), pastor (pastoral) e comunicação (bulletins)
      for (const [session, scope] of [
        [elderSession, "pastoral"],
        [pastorSession, "pastoral"],
        [commSession, "bulletins"],
      ] as const) {
        const enrol = await startEditorialMfaEnrollment(db, session, TEST_KEY, nowMs, scope);
        expect(enrol.ok).toBe(true);
        if (!enrol.ok) throw new Error("Enrollment failed");
        const { code } = await generateTotp(decodeBase32(enrol.secretBase32), nowMs);
        const verified = await verifyEditorialMfa(db, session, TEST_KEY, code, nowMs, scope);
        expect(verified.ok).toBe(true);
      }

      const makeDevotionalServiceFor = (
        session: ActiveSessionContext,
        beforeCheck?: () => Promise<void>,
      ) =>
        createDevotionalService({
          db,
          now: () => new Date(nowMs),
          requireEditor: async () => {
            await beforeCheck?.();
            const access = await checkPastoralEditorAccess(db, session, TEST_KEY, nowMs);
            if (!access.ok) {
              throw new Response(JSON.stringify({ error: access.message, code: access.code }), {
                status: access.status,
              });
            }
            return { userId: access.userId, capabilities: access.capabilities };
          },
        });

      const makeBulletinServiceFor = (session: ActiveSessionContext) =>
        createBulletinService({
          db,
          store: createR2BulletinStore(bucket),
          requireEditor: async () => {
            const access = await checkBulletinEditorAccess(db, session, TEST_KEY, nowMs);
            if (!access.ok) {
              throw new Response(JSON.stringify({ error: access.message, code: access.code }), {
                status: access.status,
              });
            }
            return { userId: access.userId };
          },
        });

      // Presbítero com MFA confirmado continua proibido em Boletins!
      const elderBulletinAccess = await makeBulletinServiceFor(elderSession).handleEditorAccess(
        new Request(`${ORIGIN}/api/boletins/access`),
      );
      expect(elderBulletinAccess.status).toBe(403);

      // Comunicação com MFA confirmado continua autorizada em Boletins, mas proibida em Devocionais!
      const commBulletinAccess = await makeBulletinServiceFor(commSession).handleEditorAccess(
        new Request(`${ORIGIN}/api/boletins/access`),
      );
      expect(commBulletinAccess.status).toBe(204);

      const commPastoralAccess = await makeDevotionalServiceFor(commSession).handleEditorAccess(
        new Request(`${ORIGIN}/api/devocionais/access`),
      );
      expect(commPastoralAccess.status).toBe(403);

      // Presbítero cria rascunho no D1 real
      const elderService = makeDevotionalServiceFor(elderSession);
      const draftRes = await elderService.handleEditorCollection(
        new Request(`${ORIGIN}/api/devocionais/editor`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: 0,
            draft: {
              kind: "estudo",
              title: "Estudo real no D1",
              summary: "Resumo fictício em D1.",
              authorDisplayName: "Pb. Fictício D1",
              bodyBlocks: [
                {
                  id: "aaaaaaaa-1111-4111-8111-111111111111",
                  type: "paragraph",
                  text: "Conteúdo textual completo em D1.",
                },
              ],
              attachments: [],
            },
          }),
        }),
      );
      expect(draftRes.status).toBe(201);
      const draft = (await draftRes.json()) as EditorDevotionalDocument;

      const pastorService = makeDevotionalServiceFor(pastorSession);
      // Both editors read the same revision before either transaction starts.
      async function concurrentChanges(method: string, payload: object) {
        let ready = 0;
        let release!: () => void;
        const bothReady = new Promise<void>((resolve) => {
          release = resolve;
        });
        const responses = await Promise.all(
          [1, 2].map(() => {
            let checks = 0;
            const service = makeDevotionalServiceFor(pastorSession, async () => {
              if (++checks !== 2) return;
              if (++ready === 2) release();
              await bothReady;
            });
            return service.handleEditorItem(
              new Request(`${ORIGIN}/api/devocionais/editor/${draft.id}`, {
                method,
                headers: { Origin: ORIGIN, "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              }),
              draft.id,
            );
          }),
        );
        expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
      }
      await concurrentChanges("PUT", { expectedRevision: 1, draft: draft.draft });
      await concurrentChanges("POST", { action: "publish", expectedRevision: 2 });

      const publicList = await pastorService.readPublicLibrary(defaultLibraryQuery);
      expect(publicList.total).toBe(1);
      expect(publicList.items[0]?.slug).toBe(draft.slug);

      await concurrentChanges("POST", { action: "withdraw", expectedRevision: 3 });
      const history = await db
        .prepare("SELECT action FROM pastoral_content_events WHERE item_id = ? ORDER BY id")
        .bind(draft.id)
        .all<{ action: string }>();
      expect(history.results.map((row) => row.action)).toEqual([
        "save_draft",
        "save_draft",
        "publish",
        "withdraw",
      ]);
      const versions = await db
        .prepare("SELECT version FROM pastoral_content_versions WHERE item_id = ? ORDER BY version")
        .bind(draft.id)
        .all<{ version: number }>();
      expect(versions.results.map((row) => row.version)).toEqual([1, 2]);

      expect(await pastorService.readPublicArticle(draft.slug)).toBeNull();
    } finally {
      await mf.dispose();
    }
  }, 30_000);
});
