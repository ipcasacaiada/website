import { deliver, emptyDeliveryResponse, PRIVATE_DELIVERY_HEADERS } from "./e03/delivery";
import { contentDisposition } from "./e03/formats";
import type { DeliveryDecision, FileLocator } from "./e03/protocol";
import {
  isUuid,
  isValidIsoDate,
  MAX_ALTERNATIVE_LENGTH,
  MAX_REQUEST_BODY_BYTES,
  editorialGateCode,
  parseMatchToken,
  rasterManifestSchema,
  type Bulletin,
  type EditorBulletin,
} from "./model";
import {
  PdfSanitizationError,
  reconstructInertPdf,
  ReconstructedPdfTooLargeError,
  sha256HexBytes,
  type RasterPageInput,
} from "./pdf-reconstruct.server";

export interface BulletinObjectStore {
  put(key: string, bytes: Uint8Array, metadata: { sha256: string; bytes: number }): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

export interface BulletinEditorIdentity {
  userId: string;
}

export interface BulletinServiceDeps {
  db: D1Database;
  store: BulletinObjectStore;
  requireEditor: () => Promise<BulletinEditorIdentity>;
  now?: () => Date;
}

interface EditionRow extends EditorBulletin {
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const BASE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

const OBJECT_KEY_PREFIX = "bulletins/";

export function bulletinObjectKey(fileId: string): string {
  return `${OBJECT_KEY_PREFIX}${fileId}.pdf`;
}

export function createR2BulletinStore(bucket: R2Bucket): BulletinObjectStore {
  return {
    async put(key, bytes, metadata) {
      await bucket.put(key, bytes, {
        httpMetadata: { contentType: "application/pdf" },
        customMetadata: {
          sha256: metadata.sha256,
          bytes: String(metadata.bytes),
          safety: "pdf-sanitized",
        },
      });
    },
    async get(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return new Uint8Array(await obj.arrayBuffer());
    },
    async delete(key) {
      await bucket.delete(key);
    },
  };
}

function emptyReply(status: number, extra: Record<string, string> = {}): Response {
  return new Response(null, {
    status,
    headers: { ...BASE_HEADERS, ...extra },
  });
}

function jsonReply(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: BASE_HEADERS });
}

async function normalizeAuthError(err: unknown): Promise<Response | null> {
  if (!(err instanceof Response)) return null;
  if (err.status === 401) return emptyReply(401);
  if (err.status === 403) {
    const code = editorialGateCode(await err.json().catch(() => null));
    if (code) {
      return jsonReply({ code }, 403);
    }
  }
  return emptyReply(403);
}

function hasValidSameOrigin(request: Request, requireOriginHeader: boolean): boolean {
  const url = new URL(request.url);
  const originHeader = request.headers.get("origin");
  if (originHeader !== null) {
    if (originHeader !== url.origin) return false;
  } else if (requireOriginHeader) {
    return false;
  }

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite !== null && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  return true;
}

async function readBoundedBody(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const parsed = Number(contentLength);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > maxBytes) {
      return null;
    }
  }

  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(0);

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
        return null;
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

  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return buffer;
}

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Error && /UNIQUE constraint failed/i.test(err.message);
}

export function createBulletinService(deps: BulletinServiceDeps) {
  const { db, store, requireEditor } = deps;
  const now = deps.now ?? (() => new Date());

  async function verifyEditor(expectedUserId?: string): Promise<BulletinEditorIdentity | Response> {
    try {
      const identity = await requireEditor();
      if (!identity || typeof identity.userId !== "string" || !identity.userId.trim()) {
        return emptyReply(403);
      }
      if (expectedUserId !== undefined && identity.userId !== expectedUserId) {
        return emptyReply(403);
      }
      return identity;
    } catch (err) {
      const response = await normalizeAuthError(err);
      if (response) return response;
      return emptyReply(503);
    }
  }

  async function listPublicEditions(): Promise<Bulletin[]> {
    const { results } = await db
      .prepare(
        `SELECT id, file_id, edition_date, alternative, state
         FROM bulletin_editions
         WHERE state IN ('current', 'archived')
         ORDER BY edition_date DESC, id ASC`,
      )
      .all<Bulletin>();
    return results;
  }

  async function listEditorEditions(): Promise<EditorBulletin[]> {
    const { results } = await db
      .prepare(
        `SELECT id, file_id, edition_date, alternative, state, revision, bytes, sha256
         FROM bulletin_editions
         ORDER BY edition_date DESC, created_at DESC, id ASC`,
      )
      .all<EditorBulletin>();
    return results;
  }

  async function findEditionByIds(id: string, fileId: string): Promise<EditionRow | null> {
    const row = await db
      .prepare(
        `SELECT id, file_id, edition_date, alternative, state, revision, bytes, sha256, created_by, created_at, updated_at
         FROM bulletin_editions
         WHERE id = ? AND file_id = ?`,
      )
      .bind(id, fileId)
      .first<EditionRow>();
    return row ?? null;
  }

  async function findPublishedEdition(id: string, fileId: string): Promise<EditionRow | null> {
    const row = await db
      .prepare(
        `SELECT id, file_id, edition_date, alternative, state, revision, bytes, sha256, created_by, created_at, updated_at
         FROM bulletin_editions
         WHERE id = ? AND file_id = ? AND state IN ('current', 'archived')`,
      )
      .bind(id, fileId)
      .first<EditionRow>();
    return row ?? null;
  }

  async function readVerifiedPdf(
    edition: Pick<EditionRow, "file_id" | "bytes" | "sha256">,
  ): Promise<Uint8Array<ArrayBuffer> | null> {
    const raw = await store.get(bulletinObjectKey(edition.file_id));
    if (!raw || raw.byteLength !== edition.bytes) return null;
    const digest = await sha256HexBytes(raw);
    if (digest !== edition.sha256) return null;
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    return copy;
  }

  async function handlePublicList(request: Request): Promise<Response> {
    if (!hasValidSameOrigin(request, false)) return emptyReply(403);
    if (request.method !== "GET") return emptyReply(405, { Allow: "GET" });
    try {
      const editions = await listPublicEditions();
      return jsonReply(editions, 200);
    } catch {
      return emptyReply(503);
    }
  }

  async function handleEditorAccess(request: Request): Promise<Response> {
    if (!hasValidSameOrigin(request, false)) return emptyReply(403);
    if (request.method !== "GET") return emptyReply(405, { Allow: "GET" });
    const editor = await verifyEditor();
    if (editor instanceof Response) return editor;
    return emptyReply(204);
  }

  async function handleEditorCollection(request: Request): Promise<Response> {
    if (request.method === "GET") {
      if (!hasValidSameOrigin(request, false)) return emptyReply(403);
      const editor = await verifyEditor();
      if (editor instanceof Response) return editor;
      try {
        const editions = await listEditorEditions();
        return jsonReply(editions, 200);
      } catch {
        return emptyReply(503);
      }
    }

    if (request.method !== "POST") return emptyReply(405, { Allow: "GET, POST" });
    if (!hasValidSameOrigin(request, true)) return emptyReply(403);

    const editorBefore = await verifyEditor();
    if (editorBefore instanceof Response) return editorBefore;

    const bodyBytes = await readBoundedBody(request, MAX_REQUEST_BODY_BYTES);
    if (bodyBytes === null) return emptyReply(413);

    let form: FormData;
    try {
      form = await new Response(bodyBytes, {
        headers: { "Content-Type": request.headers.get("content-type") ?? "" },
      }).formData();
    } catch {
      return emptyReply(400);
    }

    // Never accept raw PDF uploads directly into storage.
    if (form.has("pdf")) {
      return emptyReply(400);
    }

    const date = form.get("date");
    const alternative = form.get("alternative");
    const manifestRaw = form.get("manifest");

    if (
      typeof date !== "string" ||
      !isValidIsoDate(date) ||
      typeof alternative !== "string" ||
      !alternative.trim() ||
      alternative.trim().length > MAX_ALTERNATIVE_LENGTH ||
      typeof manifestRaw !== "string"
    ) {
      return emptyReply(400);
    }

    let manifestJson: unknown;
    try {
      manifestJson = JSON.parse(manifestRaw);
    } catch {
      return emptyReply(400);
    }

    const parsedManifest = rasterManifestSchema.safeParse(manifestJson);
    if (!parsedManifest.success) {
      return emptyReply(422);
    }

    const manifest = parsedManifest.data;
    const pages: RasterPageInput[] = [];

    for (let i = 0; i < manifest.pages.length; i += 1) {
      const part = form.get(`page_${i}`);
      if (!(part instanceof Blob) || part.size === 0) {
        return emptyReply(422);
      }
      const pageMeta = manifest.pages[i];
      pages.push({
        width: pageMeta.width,
        height: pageMeta.height,
        pageWidthPt: pageMeta.pageWidthPt,
        pageHeightPt: pageMeta.pageHeightPt,
        encoding: manifest.format,
        data: new Uint8Array(await part.arrayBuffer()),
      });
    }

    // Reject stray extra page parts beyond manifest count.
    if (form.has(`page_${manifest.pages.length}`)) {
      return emptyReply(422);
    }

    let reconstructed: Awaited<ReturnType<typeof reconstructInertPdf>>;
    try {
      reconstructed = await reconstructInertPdf(pages);
    } catch (err) {
      if (err instanceof ReconstructedPdfTooLargeError) return emptyReply(413);
      if (err instanceof PdfSanitizationError) return emptyReply(422);
      return emptyReply(422);
    }

    const id = crypto.randomUUID();
    const fileId = crypto.randomUUID();
    const objectKey = bulletinObjectKey(fileId);
    const trimmedAlternative = alternative.trim();
    const timestamp = now().toISOString();

    try {
      await store.put(objectKey, reconstructed.bytes, {
        sha256: reconstructed.sha256,
        bytes: reconstructed.bytes.byteLength,
      });
    } catch {
      return emptyReply(503);
    }

    // Reconfirm editorial session & second factor AFTER storing object and BEFORE mutating D1.
    const editorAfter = await verifyEditor(editorBefore.userId);
    if (editorAfter instanceof Response) {
      await store.delete(objectKey).catch(() => undefined);
      return editorAfter;
    }

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO bulletin_editions
              (id, file_id, edition_date, alternative, sha256, bytes, state, revision, created_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'draft', 1, ?, ?, ?)`,
          )
          .bind(
            id,
            fileId,
            date,
            trimmedAlternative,
            reconstructed.sha256,
            reconstructed.bytes.byteLength,
            editorAfter.userId,
            timestamp,
            timestamp,
          ),
        db
          .prepare(
            `INSERT INTO bulletin_events
              (edition_id, actor_id, action, from_state, to_state, from_revision, to_revision, occurred_at)
             VALUES (?, ?, 'draft', NULL, 'draft', NULL, 1, ?)`,
          )
          .bind(id, editorAfter.userId, timestamp),
      ]);
    } catch {
      // D1 may have committed even if the acknowledgement was lost.
      try {
        const saved = await findEditionByIds(id, fileId);
        if (!saved) {
          await store.delete(objectKey);
          return emptyReply(503);
        }
      } catch {
        return emptyReply(503);
      }
    }

    const created: EditorBulletin = {
      id,
      file_id: fileId,
      edition_date: date,
      alternative: trimmedAlternative,
      state: "draft",
      revision: 1,
      bytes: reconstructed.bytes.byteLength,
      sha256: reconstructed.sha256,
    };

    return jsonReply(created, 201);
  }

  async function handleEditorItem(request: Request, id: string, fileId: string): Promise<Response> {
    if (!isUuid(id) || !isUuid(fileId)) return emptyReply(404);

    if (request.method === "GET") {
      if (!hasValidSameOrigin(request, false)) return emptyReply(403);
      const editorBefore = await verifyEditor();
      if (editorBefore instanceof Response) return editorBefore;

      const edition = await findEditionByIds(id, fileId);
      if (!edition) return emptyReply(404);

      const pdfBytes = await readVerifiedPdf(edition);
      if (!pdfBytes) return emptyReply(503);

      // Reconfirm editorial session before releasing private preview bytes.
      const editorAfter = await verifyEditor(editorBefore.userId);
      if (editorAfter instanceof Response) return editorAfter;

      return new Response(pdfBytes, {
        status: 200,
        headers: {
          ...PRIVATE_DELIVERY_HEADERS,
          "Content-Type": "application/pdf",
          "Content-Length": String(pdfBytes.byteLength),
          "Content-Disposition": contentDisposition(
            `boletim-${edition.edition_date}.pdf`,
            "application/pdf",
            "inline",
          ),
        },
      });
    }

    if (request.method !== "POST") return emptyReply(405, { Allow: "GET, POST" });
    if (!hasValidSameOrigin(request, true)) return emptyReply(403);

    const editorBefore = await verifyEditor();
    if (editorBefore instanceof Response) return editorBefore;

    const action = request.headers.get("x-bulletin-action");
    const stateHeader = request.headers.get("x-bulletin-state");
    const legacyHeader = request.headers.get("if-match");
    const expected = parseMatchToken(stateHeader ?? legacyHeader);
    if (stateHeader !== null && legacyHeader !== null) {
      const legacy = parseMatchToken(legacyHeader);
      if (
        !expected ||
        !legacy ||
        expected.state !== legacy.state ||
        expected.revision !== legacy.revision
      ) {
        return emptyReply(400);
      }
    }

    if ((action !== "publish" && action !== "withdraw") || !expected) {
      return emptyReply(400);
    }

    const edition = await findEditionByIds(id, fileId);
    if (!edition) return emptyReply(404);

    if (action === "publish" && expected.state !== "draft") {
      return emptyReply(409);
    }
    if (action === "withdraw" && expected.state !== "current" && expected.state !== "archived") {
      return emptyReply(409);
    }
    if (edition.state !== expected.state || edition.revision !== expected.revision) {
      return emptyReply(409);
    }

    if (action === "publish") {
      const pdfBytes = await readVerifiedPdf(edition);
      if (!pdfBytes) return emptyReply(503);
    }

    // Reconfirm editorial session & second factor RIGHT BEFORE the atomic DB mutation.
    const editorAfter = await verifyEditor(editorBefore.userId);
    if (editorAfter instanceof Response) return editorAfter;

    const timestamp = now().toISOString();

    if (action === "publish") {
      try {
        const results = await db.batch([
          // 1. Log archiving of previous current edition ONLY IF target draft still matches CAS.
          db
            .prepare(
              `INSERT INTO bulletin_events
                (edition_id, actor_id, action, from_state, to_state, from_revision, to_revision, occurred_at)
               SELECT cur.id, ?, 'archived', cur.state, 'archived', cur.revision, cur.revision + 1, ?
               FROM bulletin_editions cur
               WHERE cur.state = 'current'
                 AND EXISTS (
                   SELECT 1 FROM bulletin_editions target
                   WHERE target.id = ? AND target.file_id = ? AND target.state = 'draft' AND target.revision = ?
                 )`,
            )
            .bind(editorAfter.userId, timestamp, id, fileId, expected.revision),
          // 2. Archive previous current edition ONLY IF target draft still matches CAS.
          db
            .prepare(
              `UPDATE bulletin_editions
               SET state = 'archived', revision = revision + 1, updated_at = ?
               WHERE state = 'current'
                 AND EXISTS (
                   SELECT 1 FROM bulletin_editions target
                   WHERE target.id = ? AND target.file_id = ? AND target.state = 'draft' AND target.revision = ?
                 )`,
            )
            .bind(timestamp, id, fileId, expected.revision),
          // 3. Promote target draft to current atomically. Duplicate edition_date triggers UNIQUE rollback.
          db
            .prepare(
              `UPDATE bulletin_editions
               SET state = 'current', revision = revision + 1, updated_at = ?
               WHERE id = ? AND file_id = ? AND state = 'draft' AND revision = ?`,
            )
            .bind(timestamp, id, fileId, expected.revision),
          // 4. Record publish event only if promotion matched.
          db
            .prepare(
              `INSERT INTO bulletin_events
                (edition_id, actor_id, action, from_state, to_state, from_revision, to_revision, occurred_at)
               SELECT id, ?, 'current', 'draft', 'current', ?, revision, ?
               FROM bulletin_editions
               WHERE id = ? AND file_id = ? AND state = 'current' AND revision = ?`,
            )
            .bind(
              editorAfter.userId,
              expected.revision,
              timestamp,
              id,
              fileId,
              expected.revision + 1,
            ),
        ]);

        const promotedChanges = results[2]?.meta?.changes ?? 0;
        if (promotedChanges !== 1) {
          return emptyReply(409);
        }
        return emptyReply(204);
      } catch (err) {
        if (isUniqueConstraintError(err)) {
          return emptyReply(409);
        }
        return emptyReply(503);
      }
    }

    // Withdraw (current | archived -> withdrawn) atomically with CAS check.
    try {
      const results = await db.batch([
        db
          .prepare(
            `UPDATE bulletin_editions
             SET state = 'withdrawn', revision = revision + 1, updated_at = ?
             WHERE id = ? AND file_id = ? AND state = ? AND state IN ('current', 'archived') AND revision = ?`,
          )
          .bind(timestamp, id, fileId, expected.state, expected.revision),
        db
          .prepare(
            `INSERT INTO bulletin_events
              (edition_id, actor_id, action, from_state, to_state, from_revision, to_revision, occurred_at)
             SELECT id, ?, 'withdrawn', ?, 'withdrawn', ?, revision, ?
             FROM bulletin_editions
             WHERE id = ? AND file_id = ? AND state = 'withdrawn' AND revision = ?`,
          )
          .bind(
            editorAfter.userId,
            expected.state,
            expected.revision,
            timestamp,
            id,
            fileId,
            expected.revision + 1,
          ),
      ]);

      const withdrawnChanges = results[0]?.meta?.changes ?? 0;
      if (withdrawnChanges !== 1) {
        return emptyReply(409);
      }
      return emptyReply(204);
    } catch {
      return emptyReply(503);
    }
  }

  async function handlePublishedFile(
    request: Request,
    params: {
      itemId: string;
      attachmentId: string;
      revision: string;
      disposition: string;
    },
  ): Promise<Response> {
    if (
      !isUuid(params.itemId) ||
      !isUuid(params.attachmentId) ||
      params.revision !== "1" ||
      (params.disposition !== "inline" && params.disposition !== "download")
    ) {
      return emptyDeliveryResponse(404);
    }

    const locator: FileLocator = {
      itemId: params.itemId,
      attachmentId: params.attachmentId,
      source: { type: "published", publicationRevision: 1 },
      disposition: params.disposition,
    };

    const origin = new URL(request.url).origin;

    const decision = async (): Promise<DeliveryDecision | null> => {
      const edition = await findPublishedEdition(locator.itemId, locator.attachmentId);
      if (!edition) return null;
      const ref = { token: edition.file_id, version: edition.sha256 };
      return {
        itemId: edition.id,
        attachmentId: edition.file_id,
        source: locator.source,
        state: "ready",
        authority: null,
        name: `boletim-${edition.edition_date}.pdf`,
        mimeType: "application/pdf",
        object: {
          ref,
          size: edition.bytes,
          sha256: edition.sha256,
          scopeId: edition.id,
          private: true,
          immutable: true,
          quarantined: true,
        },
        attestation: {
          id: edition.file_id,
          object: ref,
          sha256: edition.sha256,
          size: edition.bytes,
          mimeType: "application/pdf",
          safety: "pdf-sanitized",
        },
      };
    };

    return deliver(request, locator, {
      origin,
      sessions: { resolve: async () => null },
      access: { delivery: decision },
      verifier: {
        validate: async (proof) => (await decision())?.attestation.sha256 === proof.sha256,
      },
      objects: {
        open: async (object, range, method) => {
          const edition = await findPublishedEdition(locator.itemId, locator.attachmentId);
          if (!edition || edition.sha256 !== object.sha256) {
            throw new Error("Arquivo indisponível");
          }
          const verified = await readVerifiedPdf(edition);
          if (!verified) {
            throw new Error("Arquivo indisponível");
          }
          return {
            object,
            body:
              method === "HEAD"
                ? null
                : new Blob([verified.slice(range.start, range.end + 1)]).stream(),
            close: async () => {},
          };
        },
      },
    });
  }

  return {
    listPublicEditions,
    handlePublicList,
    handleEditorAccess,
    handleEditorCollection,
    handleEditorItem,
    handlePublishedFile,
  };
}
