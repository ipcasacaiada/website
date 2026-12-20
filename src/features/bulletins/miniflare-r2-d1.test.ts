import fs from "node:fs";
import path from "node:path";
import { Miniflare } from "miniflare";
import { protectStore } from "@/server/r2-guard";
import { describe, expect, it } from "vitest";
import { RASTER_FORMAT_DEFLATE_V1, type EditorBulletin } from "./model";
import { createBulletinService, createR2BulletinStore } from "./service.server";

const ORIGIN = "http://localhost:3000";
const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

async function buildUploadForm(date: string, alternative: string): Promise<FormData> {
  const width = 24;
  const height = 32;
  const rgb = new Uint8Array(width * height * 3).fill(230);
  const compressed = new Uint8Array(
    await new Response(
      new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer(),
  );

  const form = new FormData();
  form.set("date", date);
  form.set("alternative", alternative);
  form.set(
    "manifest",
    JSON.stringify({
      format: RASTER_FORMAT_DEFLATE_V1,
      pages: [{ width, height, pageWidthPt: 595, pageHeightPt: 842 }],
    }),
  );
  form.set("page_0", new Blob([compressed], { type: "application/octet-stream" }), "page_0.bin");
  return form;
}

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

describe("Cloudflare D1 + R2 integration (Miniflare)", () => {
  it("stores sanitized PDFs and keeps the catalogue and withdrawal available during a read pause", async () => {
    const mf = new Miniflare({
      workers: [
        {
          config: {
            name: "bulletins-d1-r2-test",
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
              DB: { type: "d1", name: "website-bulletins-test" },
              BULLETINS_BUCKET: { type: "r2", name: "ipcc-bulletins-private-test" },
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
        "0010_r2_guard.sql",
      ]) {
        const sql = fs.readFileSync(path.join(REPO_ROOT, "migrations", file), "utf8");
        for (const stmt of splitSqlStatements(sql)) {
          await db.prepare(stmt).run();
        }
      }

      const editorId = "55555555-5555-4555-8555-555555555555";
      await db.batch([
        db
          .prepare(
            `INSERT INTO users (id, email, password_hash, active, email_verified_at)
             VALUES (?, ?, 'pbkdf2$210000$salt$hash', 1, '2026-01-01T00:00:00.000Z')`,
          )
          .bind(editorId, "mf-editor@example.invalid"),
        db
          .prepare(
            `INSERT INTO profiles (id, email, full_name, membership_status, active)
             VALUES (?, ?, 'Editor Miniflare', 'member', 1)`,
          )
          .bind(editorId, "mf-editor@example.invalid"),
      ]);

      const service = createBulletinService({
        db,
        store: protectStore(db, createR2BulletinStore(bucket)),
        requireEditor: async () => ({ userId: editorId }),
      });

      const uploadRes = await service.handleEditorCollection(
        new Request(`${ORIGIN}/api/boletins/editor`, {
          method: "POST",
          headers: { Origin: ORIGIN },
          body: await buildUploadForm("2026-12-13", "Boletim real em D1 e R2."),
        }),
      );
      expect(uploadRes.status).toBe(201);
      const draft = (await uploadRes.json()) as EditorBulletin;

      const previewRes = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/boletins/editor/${draft.id}/${draft.file_id}`),
        draft.id,
        draft.file_id,
      );
      expect(previewRes.status).toBe(200);
      const previewBytes = new Uint8Array(await previewRes.arrayBuffer());

      const publishRes = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/boletins/editor/${draft.id}/${draft.file_id}`, {
          method: "POST",
          headers: {
            Origin: ORIGIN,
            "X-Bulletin-Action": "publish",
            "X-Bulletin-State": "draft:1",
          },
        }),
        draft.id,
        draft.file_id,
      );
      expect(publishRes.status).toBe(204);

      const deliveredRes = await service.handlePublishedFile(
        new Request(`${ORIGIN}/cms-files/${draft.id}/${draft.file_id}/published/1/download`),
        {
          itemId: draft.id,
          attachmentId: draft.file_id,
          revision: "1",
          disposition: "download",
        },
      );
      expect(deliveredRes.status).toBe(200);
      expect(new Uint8Array(await deliveredRes.arrayBuffer())).toEqual(previewBytes);

      await db.prepare("UPDATE r2_guard SET pause_get=1 WHERE singleton=1").run();
      expect(await service.listPublicEditions()).toMatchObject([
        { alternative: "Boletim real em D1 e R2." },
      ]);
      const pausedPreview = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/boletins/editor/${draft.id}/${draft.file_id}`),
        draft.id,
        draft.file_id,
      );
      expect(pausedPreview.status).toBe(503);
      const pausedDownload = await service.handlePublishedFile(
        new Request(`${ORIGIN}/cms-files/${draft.id}/${draft.file_id}/published/1/download`),
        { itemId: draft.id, attachmentId: draft.file_id, revision: "1", disposition: "download" },
      );
      expect(pausedDownload.ok).toBe(false);
      expect((await pausedDownload.arrayBuffer()).byteLength).toBe(0);

      const withdrawRes = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/boletins/editor/${draft.id}/${draft.file_id}`, {
          method: "POST",
          headers: {
            Origin: ORIGIN,
            "X-Bulletin-Action": "withdraw",
            "X-Bulletin-State": "current:2",
          },
        }),
        draft.id,
        draft.file_id,
      );
      expect(withdrawRes.status).toBe(204);
      await db.prepare("UPDATE r2_guard SET pause_get=0 WHERE singleton=1").run();

      const afterWithdraw = await service.handlePublishedFile(
        new Request(`${ORIGIN}/cms-files/${draft.id}/${draft.file_id}/published/1/download`),
        {
          itemId: draft.id,
          attachmentId: draft.file_id,
          revision: "1",
          disposition: "download",
        },
      );
      expect(afterWithdraw.status).toBe(404);
    } finally {
      await mf.dispose();
    }
  }, 30_000);
});
