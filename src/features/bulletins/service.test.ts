import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { RASTER_FORMAT_DEFLATE_V1, type EditorBulletin } from "./model";
import { sha256HexBytes } from "./pdf-reconstruct.server";
import {
  bulletinObjectKey,
  createBulletinService,
  type BulletinEditorIdentity,
  type BulletinObjectStore,
} from "./service.server";

const ORIGIN = "http://localhost:3000";
const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

class TestD1Statement {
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
    return { success: true, meta: { changes: Number(result.changes ?? 0) } };
  }

  execSync(): { success: true; meta: { changes: number } } {
    const stmt = this.#db.prepare(this.#sql);
    const result = stmt.run(...(this.#params as never[]));
    return { success: true, meta: { changes: Number(result.changes ?? 0) } };
  }
}

function createTestD1(): { db: D1Database; sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  for (const file of [
    "0001_initial.sql",
    "0002_seed.sql",
    "0003_auth_email.sql",
    "0004_editorial_mfa.sql",
    "0005_bulletins.sql",
  ]) {
    const sql = fs.readFileSync(path.join(REPO_ROOT, "migrations", file), "utf8");
    sqlite.exec(sql);
  }

  const db = {
    prepare(sql: string) {
      return new TestD1Statement(sqlite, sql);
    },
    async batch(statements: TestD1Statement[]) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((stmt) => stmt.execSync());
        sqlite.exec("COMMIT");
        return results;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
  } as unknown as D1Database;

  return { db, sqlite };
}

function seedUser(sqlite: DatabaseSync, id: string, email: string): void {
  sqlite
    .prepare(
      `INSERT INTO users (id, email, password_hash, active, email_verified_at)
       VALUES (?, ?, 'pbkdf2$210000$salt$hash', 1, '2026-01-01T00:00:00.000Z')`,
    )
    .run(id, email);
  sqlite
    .prepare(
      `INSERT INTO profiles (id, email, full_name, membership_status, active)
       VALUES (?, ?, 'Editor Teste', 'member', 1)`,
    )
    .run(id, email);
}

function createMemoryStore() {
  const objects = new Map<string, Uint8Array>();
  const store: BulletinObjectStore = {
    async put(key, bytes) {
      objects.set(key, bytes.slice());
    },
    async get(key) {
      const found = objects.get(key);
      return found ? found.slice() : null;
    },
    async delete(key) {
      objects.delete(key);
    },
  };
  return { store, objects };
}

async function buildUploadForm(
  date: string,
  alternative: string,
  color: [number, number, number] = [245, 245, 245],
): Promise<FormData> {
  const width = 32;
  const height = 48;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < rgb.length; i += 3) {
    rgb[i] = color[0];
    rgb[i + 1] = color[1];
    rgb[i + 2] = color[2];
  }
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
      pages: [{ width, height, pageWidthPt: 595.28, pageHeightPt: 841.89 }],
    }),
  );
  form.set("page_0", new Blob([compressed], { type: "application/octet-stream" }), "page_0.bin");
  return form;
}

describe("createBulletinService", () => {
  it("executes the full lifecycle: upload -> private preview -> publish -> archive -> withdraw with exact bytes & revocation", async () => {
    const { db, sqlite } = createTestD1();
    const editorId = "11111111-1111-4111-8111-111111111111";
    seedUser(sqlite, editorId, "editor@example.invalid");
    const { store, objects } = createMemoryStore();

    const service = createBulletinService({
      db,
      store,
      requireEditor: async () => ({ userId: editorId }),
    });

    // 1. Access check succeeds with 204 and private/no-store cache headers
    const accessRes = await service.handleEditorAccess(
      new Request(`${ORIGIN}/api/boletins/access`),
    );
    expect(accessRes.status).toBe(204);
    expect(accessRes.headers.get("cache-control")).toBe("private, no-store");

    // 2. Upload draft #1
    const uploadRes = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-06", "Culto matutino 9h e noturno 18h."),
      }),
    );
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.headers.get("cache-control")).toBe("private, no-store");
    const draft1 = (await uploadRes.json()) as EditorBulletin;
    expect(draft1.state).toBe("draft");
    expect(draft1.revision).toBe(1);
    expect(objects.has(bulletinObjectKey(draft1.file_id))).toBe(true);

    // 3. Draft is NOT public and its /cms-files URL is protected (empty 404)
    const publicBefore = await service.handlePublicList(new Request(`${ORIGIN}/api/boletins`));
    expect(publicBefore.status).toBe(200);
    expect(await publicBefore.json()).toEqual([]);

    const draftPublicUrl = `${ORIGIN}/cms-files/${draft1.id}/${draft1.file_id}/published/1/inline`;
    const draftPublicRes = await service.handlePublishedFile(new Request(draftPublicUrl), {
      itemId: draft1.id,
      attachmentId: draft1.file_id,
      revision: "1",
      disposition: "inline",
    });
    expect(draftPublicRes.status).toBe(404);
    expect(draftPublicRes.headers.get("cache-control")).toBe("private, no-store");
    expect(await draftPublicRes.text()).toBe("");

    // 4. Editor views private preview of the exact reconstructed bytes
    const previewRes = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft1.id}/${draft1.file_id}`),
      draft1.id,
      draft1.file_id,
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get("content-type")).toBe("application/pdf");
    expect(previewRes.headers.get("cache-control")).toBe("private, no-store");
    expect(previewRes.headers.get("content-security-policy")).toContain("sandbox");
    const previewBytes = new Uint8Array(await previewRes.arrayBuffer());
    expect(previewBytes.byteLength).toBe(draft1.bytes);
    expect(await sha256HexBytes(previewBytes)).toBe(draft1.sha256);

    // 5. Publishing requires the expected state and revision (400 missing, 409 stale).
    const missingMatch = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft1.id}/${draft1.file_id}`, {
        method: "POST",
        headers: { Origin: ORIGIN, "X-Bulletin-Action": "publish" },
      }),
      draft1.id,
      draft1.file_id,
    );
    expect(missingMatch.status).toBe(400);

    const malformedMatch = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft1.id}/${draft1.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "If-Match": "draft",
        },
      }),
      draft1.id,
      draft1.file_id,
    );
    expect(malformedMatch.status).toBe(400);

    const staleMatch = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft1.id}/${draft1.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "X-Bulletin-State": "draft:99",
        },
      }),
      draft1.id,
      draft1.file_id,
    );
    expect(staleMatch.status).toBe(409);

    const conflictingHeaders = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft1.id}/${draft1.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "X-Bulletin-State": "draft:99",
          "If-Match": "draft:1",
        },
      }),
      draft1.id,
      draft1.file_id,
    );
    expect(conflictingHeaders.status).toBe(400);

    // 6. Publish succeeds with exact state:revision
    const publishRes = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft1.id}/${draft1.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "If-Match": "draft:1",
        },
      }),
      draft1.id,
      draft1.file_id,
    );
    expect(publishRes.status).toBe(204);

    // Replaying the same If-Match returns 409 Conflict
    const replayPublish = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft1.id}/${draft1.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "If-Match": "draft:1",
        },
      }),
      draft1.id,
      draft1.file_id,
    );
    expect(replayPublish.status).toBe(409);

    // 7. Public delivery returns the exact same sanitized bytes (inline, download, HEAD, Range)
    const inlineRes = await service.handlePublishedFile(new Request(draftPublicUrl), {
      itemId: draft1.id,
      attachmentId: draft1.file_id,
      revision: "1",
      disposition: "inline",
    });
    expect(inlineRes.status).toBe(200);
    expect(inlineRes.headers.get("content-type")).toBe("application/pdf");
    expect(inlineRes.headers.get("cache-control")).toBe("private, no-store");
    expect(inlineRes.headers.get("content-disposition")).toContain(
      'inline; filename="boletim-2026-12-06.pdf"',
    );
    const deliveredBytes = new Uint8Array(await inlineRes.arrayBuffer());
    expect(deliveredBytes).toEqual(previewBytes);

    const downloadUrl = `${ORIGIN}/cms-files/${draft1.id}/${draft1.file_id}/published/1/download`;
    const downloadRes = await service.handlePublishedFile(new Request(downloadUrl), {
      itemId: draft1.id,
      attachmentId: draft1.file_id,
      revision: "1",
      disposition: "download",
    });
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get("content-disposition")).toContain(
      'attachment; filename="boletim-2026-12-06.pdf"',
    );
    expect(new Uint8Array(await downloadRes.arrayBuffer())).toEqual(previewBytes);

    const headRes = await service.handlePublishedFile(
      new Request(draftPublicUrl, { method: "HEAD" }),
      {
        itemId: draft1.id,
        attachmentId: draft1.file_id,
        revision: "1",
        disposition: "inline",
      },
    );
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get("content-length")).toBe(String(previewBytes.byteLength));
    expect((await headRes.arrayBuffer()).byteLength).toBe(0);

    const rangeRes = await service.handlePublishedFile(
      new Request(draftPublicUrl, { headers: { Range: "bytes=0-15" } }),
      {
        itemId: draft1.id,
        attachmentId: draft1.file_id,
        revision: "1",
        disposition: "inline",
      },
    );
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get("content-range")).toBe(`bytes 0-15/${previewBytes.byteLength}`);
    expect(new Uint8Array(await rangeRes.arrayBuffer())).toEqual(previewBytes.subarray(0, 16));

    // 8. Publishing a duplicate date rolls back atomically (current stays current!)
    const dupRes = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-06", "Tentativa de data duplicada."),
      }),
    );
    const dupDraft = (await dupRes.json()) as EditorBulletin;
    const dupPublish = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${dupDraft.id}/${dupDraft.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "If-Match": "draft:1",
        },
      }),
      dupDraft.id,
      dupDraft.file_id,
    );
    expect(dupPublish.status).toBe(409);

    // Original edition MUST still be current (not archived!)
    const publicAfterDup = (await (
      await service.handlePublicList(new Request(`${ORIGIN}/api/boletins`))
    ).json()) as Array<{ id: string; state: string }>;
    expect(publicAfterDup).toHaveLength(1);
    expect(publicAfterDup[0]).toMatchObject({ id: draft1.id, state: "current" });

    // 9. Publishing a newer edition atomically archives the first and promotes the second
    const upload2 = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-13", "Culto da semana seguinte.", [200, 220, 240]),
      }),
    );
    const draft2 = (await upload2.json()) as EditorBulletin;
    const publish2 = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft2.id}/${draft2.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "If-Match": "draft:1",
        },
      }),
      draft2.id,
      draft2.file_id,
    );
    expect(publish2.status).toBe(204);

    const publicBoth = (await (
      await service.handlePublicList(new Request(`${ORIGIN}/api/boletins`))
    ).json()) as Array<{ id: string; state: string; edition_date: string }>;
    expect(publicBoth).toEqual([
      expect.objectContaining({ id: draft2.id, state: "current", edition_date: "2026-12-13" }),
      expect.objectContaining({ id: draft1.id, state: "archived", edition_date: "2026-12-06" }),
    ]);

    // 10. Withdraw revokes URLs immediately and updates public list
    const withdrawStale = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft2.id}/${draft2.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "withdraw",
          "If-Match": "current:1",
        },
      }),
      draft2.id,
      draft2.file_id,
    );
    expect(withdrawStale.status).toBe(409);

    const withdrawOk = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft2.id}/${draft2.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "withdraw",
          "If-Match": "current:2",
        },
      }),
      draft2.id,
      draft2.file_id,
    );
    expect(withdrawOk.status).toBe(204);

    // Public URLs for withdrawn edition immediately return empty 404
    const revokedInline = await service.handlePublishedFile(
      new Request(`${ORIGIN}/cms-files/${draft2.id}/${draft2.file_id}/published/1/inline`),
      {
        itemId: draft2.id,
        attachmentId: draft2.file_id,
        revision: "1",
        disposition: "inline",
      },
    );
    expect(revokedInline.status).toBe(404);
    expect(revokedInline.headers.get("cache-control")).toBe("private, no-store");
    expect(await revokedInline.text()).toBe("");

    const revokedDownload = await service.handlePublishedFile(
      new Request(`${ORIGIN}/cms-files/${draft2.id}/${draft2.file_id}/published/1/download`),
      {
        itemId: draft2.id,
        attachmentId: draft2.file_id,
        revision: "1",
        disposition: "download",
      },
    );
    expect(revokedDownload.status).toBe(404);

    // Archived edition remains available in public list and deliverable
    const publicRemaining = (await (
      await service.handlePublicList(new Request(`${ORIGIN}/api/boletins`))
    ).json()) as Array<{ id: string; state: string }>;
    expect(publicRemaining).toHaveLength(1);
    expect(publicRemaining[0]).toMatchObject({ id: draft1.id, state: "archived" });
  });

  it("denies unauthenticated users (401), ordinary members (403), raw PDF uploads (400), and cross-origin CSRF (403)", async () => {
    const { db, sqlite } = createTestD1();
    const editorId = "22222222-2222-4222-8222-222222222222";
    seedUser(sqlite, editorId, "editor2@example.invalid");
    const { store } = createMemoryStore();

    let authMode: "unauth" | "member" | "editor" = "unauth";
    const service = createBulletinService({
      db,
      store,
      requireEditor: async () => {
        if (authMode === "unauth") throw new Response(null, { status: 401 });
        if (authMode === "member") throw new Response(null, { status: 403 });
        return { userId: editorId };
      },
    });

    // Unauthenticated -> 401 with private, no-store
    const unauthAccess = await service.handleEditorAccess(
      new Request(`${ORIGIN}/api/boletins/access`),
    );
    expect(unauthAccess.status).toBe(401);
    expect(unauthAccess.headers.get("cache-control")).toBe("private, no-store");

    const unauthList = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`),
    );
    expect(unauthList.status).toBe(401);

    // Ordinary member -> 403
    authMode = "member";
    const memberAccess = await service.handleEditorAccess(
      new Request(`${ORIGIN}/api/boletins/access`),
    );
    expect(memberAccess.status).toBe(403);
    expect(memberAccess.headers.get("cache-control")).toBe("private, no-store");

    const memberUpload = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-20", "Texto"),
      }),
    );
    expect(memberUpload.status).toBe(403);

    // Editor: raw PDF upload is ALWAYS rejected
    authMode = "editor";
    const rawPdfForm = new FormData();
    rawPdfForm.set("date", "2026-12-20");
    rawPdfForm.set("alternative", "Texto");
    rawPdfForm.set(
      "pdf",
      new File(["%PDF-1.7\nmalicious"], "boletim.pdf", { type: "application/pdf" }),
    );
    const rawPdfRes = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: rawPdfForm,
      }),
    );
    expect(rawPdfRes.status).toBe(400);

    // Cross-origin POST is rejected (CSRF)
    const csrfRes = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: "https://evil.example" },
        body: await buildUploadForm("2026-12-20", "Texto"),
      }),
    );
    expect(csrfRes.status).toBe(403);
  });

  it("reconfirms editorial session before mutating D1 and rolls back orphan storage if revoked mid-request", async () => {
    const { db, sqlite } = createTestD1();
    const editorId = "33333333-3333-4333-8333-333333333333";
    seedUser(sqlite, editorId, "editor3@example.invalid");
    const { store, objects } = createMemoryStore();

    let checks = 0;
    let revokeOnSecondCheck = true;

    const service = createBulletinService({
      db,
      store,
      requireEditor: async (): Promise<BulletinEditorIdentity> => {
        checks += 1;
        if (revokeOnSecondCheck && checks === 2) {
          throw new Response(null, { status: 403 });
        }
        return { userId: editorId };
      },
    });

    // Session revoked between R2 put and D1 insert -> 403, zero rows inserted, R2 object cleaned up
    const uploadRevoked = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-27", "Texto."),
      }),
    );
    expect(uploadRevoked.status).toBe(403);
    expect(objects.size).toBe(0);
    const countRow = sqlite.prepare("SELECT COUNT(*) as c FROM bulletin_editions").get() as {
      c: number;
    };
    expect(countRow.c).toBe(0);

    // Now allow upload, then revoke session right before publish mutation
    revokeOnSecondCheck = false;
    const okUpload = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-27", "Texto válido."),
      }),
    );
    expect(okUpload.status).toBe(201);
    const draft = (await okUpload.json()) as EditorBulletin;

    checks = 0;
    revokeOnSecondCheck = true;
    const publishRevoked = await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft.id}/${draft.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "If-Match": "draft:1",
        },
      }),
      draft.id,
      draft.file_id,
    );
    expect(publishRevoked.status).toBe(403);
    const stateRow = sqlite
      .prepare("SELECT state, revision FROM bulletin_editions WHERE id = ?")
      .get(draft.id) as { state: string; revision: number };
    expect(stateRow).toEqual({ state: "draft", revision: 1 });
  });

  it("preserva o PDF se cair a confirmação de gravação do rascunho no D1", async () => {
    const { db, sqlite } = createTestD1();
    const editorId = crypto.randomUUID();
    seedUser(sqlite, editorId, "editora@example.invalid");
    const { store, objects } = createMemoryStore();
    const batch = db.batch.bind(db);
    db.batch = async (statements) => {
      await batch(statements);
      throw new Error("Resposta perdida após o commit.");
    };
    const service = createBulletinService({
      db,
      store,
      requireEditor: async () => ({ userId: editorId }),
    });
    const response = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-13", "Ensaio"),
      }),
    );
    expect(response.status).toBe(201);
    const { id, file_id } = (await response.json()) as EditorBulletin;
    expect(objects.size).toBe(1);
    expect(
      (
        await service.handleEditorItem(
          new Request(`${ORIGIN}/api/boletins/editor/${id}/${file_id}`),
          id,
          file_id,
        )
      ).status,
    ).toBe(200);
    expect(sqlite.prepare("SELECT count(*) AS n FROM bulletin_events").get()).toEqual({ n: 1 });
  });

  it("refuses delivery when stored object bytes do not match attested SHA-256", async () => {
    const { db, sqlite } = createTestD1();
    const editorId = "44444444-4444-4444-8444-444444444444";
    seedUser(sqlite, editorId, "editor4@example.invalid");
    const { store, objects } = createMemoryStore();

    const service = createBulletinService({
      db,
      store,
      requireEditor: async () => ({ userId: editorId }),
    });

    const upload = await service.handleEditorCollection(
      new Request(`${ORIGIN}/api/boletins/editor`, {
        method: "POST",
        headers: { Origin: ORIGIN },
        body: await buildUploadForm("2026-12-20", "Texto íntegro."),
      }),
    );
    const draft = (await upload.json()) as EditorBulletin;

    await service.handleEditorItem(
      new Request(`${ORIGIN}/api/boletins/editor/${draft.id}/${draft.file_id}`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "X-Bulletin-Action": "publish",
          "If-Match": "draft:1",
        },
      }),
      draft.id,
      draft.file_id,
    );

    // Corrupt a single byte in storage (same length, different SHA-256)
    const key = bulletinObjectKey(draft.file_id);
    const stored = objects.get(key)!;
    const tampered = stored.slice();
    tampered[tampered.length - 1] ^= 0xff;
    objects.set(key, tampered);

    const res = await service.handlePublishedFile(
      new Request(`${ORIGIN}/cms-files/${draft.id}/${draft.file_id}/published/1/inline`),
      {
        itemId: draft.id,
        attachmentId: draft.file_id,
        revision: "1",
        disposition: "inline",
      },
    );
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("");
  });
});
