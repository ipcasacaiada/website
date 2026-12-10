import type { PastoralEditorIdentity } from "@/server/editorial-access";
import { libraryLocation, libraryQueryFromLocation } from "./library-location";
import {
  buildLibraryPage,
  LibraryContractError,
  parseLibraryQuery,
  type LibraryPage,
  type LibraryQuery,
} from "./library-query";
import {
  DEVOTIONAL_LIMITS,
  DevotionalValidationError,
  editorialGateCode,
  hasBodyText,
  isValidSlug,
  isValidUuid,
  parseBodyBlocks,
  parseDraftFields,
  parseRevision,
  type ContentBlock,
  type DevotionalPermissions,
  type EditorDevotionalDocument,
  type EditorDevotionalEntry,
  type PastoralKind,
  type PastoralStatus,
  type PublicDevotionalDocument,
  type PublicDevotionalSummary,
} from "./model";

export interface DevotionalServiceDeps {
  db: D1Database;
  requireEditor: () => Promise<PastoralEditorIdentity>;
  now?: () => Date;
}

interface PublicSummaryRow {
  id: string;
  slug: string;
  kind: PastoralKind;
  title: string;
  summary: string;
  author_display_name: string;
  published_at: string;
}

interface PublicArticleRow extends PublicSummaryRow {
  publication_revision: number;
  body_blocks_json: string;
  attachments_json: string;
}

interface EditorHeadWithWorkingRow {
  id: string;
  slug: string;
  kind: PastoralKind;
  creator_user_id: string;
  status: PastoralStatus;
  revision: number;
  working_version: number;
  published_version: number | null;
  publication_revision: number | null;
  published_at: string | null;
  published_title: string | null;
  published_summary: string | null;
  published_author_display_name: string | null;
  updated_at: string;
  working_title: string;
  working_summary: string;
  working_author_display_name: string;
  working_body_blocks_json: string;
  working_attachments_json: string;
}

const BASE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function emptyReply(status: number, extra: Record<string, string> = {}): Response {
  return new Response(null, {
    status,
    headers: { ...BASE_HEADERS, ...extra },
  });
}

function jsonReply(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...BASE_HEADERS, ...extra } });
}

async function normalizeAuthError(err: unknown): Promise<Response | null> {
  if (!(err instanceof Response)) return null;
  if (err.status === 401) return jsonReply({ error: "Autenticação obrigatória." }, 401);
  if (err.status === 403) {
    const body = await err.json().catch(() => null);
    const code = editorialGateCode(body);
    if (code) {
      return jsonReply({ code }, 403);
    }
  }
  return jsonReply({ error: "Sem permissão para esta área editorial." }, 403);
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

async function readBoundedJson(
  request: Request,
  maxBytes = DEVOTIONAL_LIMITS.maxRequestBodyBytes,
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
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400 };
  }
}

function itemPermissions(
  editor: PastoralEditorIdentity,
  creatorUserId: string,
): DevotionalPermissions {
  if (editor.capabilities.canPublish) {
    return {
      canEdit: true,
      canPublish: true,
      canWithdraw: editor.capabilities.canWithdraw,
    };
  }
  const isOwner = creatorUserId === editor.userId;
  return {
    canEdit: isOwner,
    canPublish: false,
    canWithdraw: false,
  };
}

function parseStoredBlocks(rawJson: string): ContentBlock[] {
  return parseBodyBlocks(JSON.parse(rawJson));
}

function mapEditorEntry(
  row: EditorHeadWithWorkingRow,
  editor: PastoralEditorIdentity,
): EditorDevotionalEntry {
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    status: row.status,
    revision: row.revision,
    workingVersion: row.working_version,
    publishedVersion: row.published_version,
    publicationRevision: row.publication_revision,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    title: row.working_title,
    summary: row.working_summary,
    authorDisplayName: row.working_author_display_name,
    hasUnpublishedChanges:
      row.status === "published" && row.published_version !== row.working_version,
    permissions: itemPermissions(editor, row.creator_user_id),
  };
}

function mapEditorDocument(
  row: EditorHeadWithWorkingRow,
  editor: PastoralEditorIdentity,
): EditorDevotionalDocument {
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    status: row.status,
    revision: row.revision,
    workingVersion: row.working_version,
    publishedVersion: row.published_version,
    publicationRevision: row.publication_revision,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    hasUnpublishedChanges:
      row.status === "published" && row.published_version !== row.working_version,
    draft: {
      kind: row.kind,
      title: row.working_title,
      summary: row.working_summary,
      authorDisplayName: row.working_author_display_name,
      bodyBlocks: parseStoredBlocks(row.working_body_blocks_json),
      attachments: [],
    },
    publishedSnapshot:
      row.status === "published" &&
      row.published_title !== null &&
      row.published_summary !== null &&
      row.published_author_display_name !== null &&
      row.published_at !== null &&
      row.publication_revision !== null
        ? {
            title: row.published_title,
            summary: row.published_summary,
            authorDisplayName: row.published_author_display_name,
            publishedAt: row.published_at,
            publicationRevision: row.publication_revision,
          }
        : null,
    permissions: itemPermissions(editor, row.creator_user_id),
  };
}

export function createDevotionalService(deps: DevotionalServiceDeps) {
  const { db, requireEditor } = deps;
  const now = deps.now ?? (() => new Date());

  async function verifyEditor(expectedUserId?: string): Promise<PastoralEditorIdentity | Response> {
    try {
      const identity = await requireEditor();
      if (expectedUserId && identity.userId !== expectedUserId) {
        return jsonReply({ error: "Sessão editorial alterada." }, 403);
      }
      return identity;
    } catch (err) {
      const normalized = await normalizeAuthError(err);
      if (normalized) return normalized;
      return emptyReply(503);
    }
  }

  async function readPublicLibrary(query: LibraryQuery): Promise<LibraryPage> {
    const parsedQuery = parseLibraryQuery(query);
    const { results } = await db
      .prepare(
        `SELECT id,
                slug,
                kind,
                published_title AS title,
                published_summary AS summary,
                published_author_display_name AS author_display_name,
                published_at
         FROM pastoral_contents
         WHERE status = 'published'
           AND published_version IS NOT NULL
           AND publication_revision IS NOT NULL
           AND published_at IS NOT NULL
           AND published_title IS NOT NULL
           AND published_summary IS NOT NULL
           AND published_author_display_name IS NOT NULL
           AND published_attachments_json = '[]'
           AND kind IN ('editorial', 'devocional', 'estudo')
         ORDER BY published_at DESC, id ASC`,
      )
      .all<PublicSummaryRow>();

    const summaries: PublicDevotionalSummary[] = (results ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      kind: row.kind,
      title: row.title,
      summary: row.summary,
      authorDisplayName: row.author_display_name,
      publishedAt: row.published_at,
    }));

    return buildLibraryPage(summaries, parsedQuery);
  }

  async function readPublicArticle(slug: string): Promise<PublicDevotionalDocument | null> {
    if (!isValidSlug(slug)) return null;

    const row = await db
      .prepare(
        `SELECT id,
                slug,
                kind,
                published_title AS title,
                published_summary AS summary,
                published_author_display_name AS author_display_name,
                published_at,
                publication_revision,
                published_body_blocks_json AS body_blocks_json,
                published_attachments_json AS attachments_json
         FROM pastoral_contents
         WHERE slug = ?
           AND status = 'published'
           AND published_version IS NOT NULL
           AND publication_revision IS NOT NULL
           AND published_at IS NOT NULL
           AND published_title IS NOT NULL
           AND published_summary IS NOT NULL
           AND published_author_display_name IS NOT NULL
           AND published_body_blocks_json IS NOT NULL
           AND published_attachments_json = '[]'
           AND kind IN ('editorial', 'devocional', 'estudo')
         LIMIT 1`,
      )
      .bind(slug)
      .first<PublicArticleRow>();

    if (!row) return null;

    try {
      const bodyBlocks = parseStoredBlocks(row.body_blocks_json);
      return {
        id: row.id,
        slug: row.slug,
        kind: row.kind,
        title: row.title,
        summary: row.summary,
        authorDisplayName: row.author_display_name,
        publishedAt: row.published_at,
        publicationRevision: row.publication_revision,
        bodyBlocks,
        attachments: [],
      };
    } catch {
      return null;
    }
  }

  async function findEditorItemById(id: string): Promise<EditorHeadWithWorkingRow | null> {
    const row = await db
      .prepare(
        `SELECT c.id,
                c.slug,
                c.kind,
                c.creator_user_id,
                c.status,
                c.revision,
                c.working_version,
                c.published_version,
                c.publication_revision,
                c.published_at,
                c.published_title,
                c.published_summary,
                c.published_author_display_name,
                c.updated_at,
                v.title AS working_title,
                v.summary AS working_summary,
                v.author_display_name AS working_author_display_name,
                v.body_blocks_json AS working_body_blocks_json,
                v.attachments_json AS working_attachments_json
         FROM pastoral_contents c
         JOIN pastoral_content_versions v
           ON v.item_id = c.id AND v.version = c.working_version
         WHERE c.id = ?
         LIMIT 1`,
      )
      .bind(id)
      .first<EditorHeadWithWorkingRow>();

    return row ?? null;
  }

  async function handlePublicLibrary(request: Request): Promise<Response> {
    if (request.method === "GET" || request.method === "HEAD") {
      try {
        const url = new URL(request.url);
        const query = libraryQueryFromLocation(
          libraryLocation(Object.fromEntries(url.searchParams.entries())),
        );
        const page = await readPublicLibrary(query);
        if (request.method === "HEAD") {
          return emptyReply(200, { "Content-Type": "application/json; charset=utf-8" });
        }
        return jsonReply({ outcome: "ok", payload: page });
      } catch (err) {
        if (err instanceof LibraryContractError) {
          return jsonReply({ outcome: "invalid", payload: null }, 400);
        }
        return jsonReply({ outcome: "unavailable", payload: null }, 503);
      }
    }

    if (request.method !== "POST") {
      return jsonReply({ outcome: "unavailable", payload: null }, 405, {
        Allow: "GET, HEAD, POST",
      });
    }

    const decoded = await readBoundedJson(request);
    if (!decoded.ok) {
      return jsonReply({ outcome: "unavailable", payload: null }, decoded.status);
    }

    let query: LibraryQuery;
    try {
      query = parseLibraryQuery(decoded.value);
    } catch {
      return jsonReply({ outcome: "invalid", payload: null }, 400);
    }

    try {
      const page = await readPublicLibrary(query);
      return jsonReply({ outcome: "ok", payload: page });
    } catch {
      return jsonReply({ outcome: "unavailable", payload: null }, 503);
    }
  }

  async function handlePublicArticle(request: Request, slug: string): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return emptyReply(405, { Allow: "GET, HEAD" });
    }

    if (!isValidSlug(slug)) {
      return emptyReply(404);
    }

    try {
      const article = await readPublicArticle(slug);
      if (!article) return emptyReply(404);
      if (request.method === "HEAD") {
        return emptyReply(200, { "Content-Type": "application/json; charset=utf-8" });
      }
      return jsonReply(article);
    } catch {
      return emptyReply(503);
    }
  }

  async function handleEditorAccess(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return emptyReply(405, { Allow: "GET, HEAD" });
    }
    if (!hasValidSameOrigin(request, false)) return emptyReply(403);

    const editor = await verifyEditor();
    if (editor instanceof Response) return editor;

    if (request.method === "HEAD") {
      return emptyReply(200);
    }
    return jsonReply({ ok: true, userId: editor.userId, capabilities: editor.capabilities });
  }

  async function handleEditorCollection(request: Request): Promise<Response> {
    if (request.method === "GET") {
      if (!hasValidSameOrigin(request, false)) return emptyReply(403);
      const editor = await verifyEditor();
      if (editor instanceof Response) return editor;

      try {
        const statement = editor.capabilities.canPublish
          ? db.prepare(
              `SELECT c.id,
                      c.slug,
                      c.kind,
                      c.creator_user_id,
                      c.status,
                      c.revision,
                      c.working_version,
                      c.published_version,
                      c.publication_revision,
                      c.published_at,
                      c.published_title,
                      c.published_summary,
                      c.published_author_display_name,
                      c.updated_at,
                      v.title AS working_title,
                      v.summary AS working_summary,
                      v.author_display_name AS working_author_display_name,
                      v.body_blocks_json AS working_body_blocks_json,
                      v.attachments_json AS working_attachments_json
               FROM pastoral_contents c
               JOIN pastoral_content_versions v
                 ON v.item_id = c.id AND v.version = c.working_version
               ORDER BY c.updated_at DESC, c.id ASC`,
            )
          : db
              .prepare(
                `SELECT c.id,
                        c.slug,
                        c.kind,
                        c.creator_user_id,
                        c.status,
                        c.revision,
                        c.working_version,
                        c.published_version,
                        c.publication_revision,
                        c.published_at,
                        c.published_title,
                        c.published_summary,
                        c.published_author_display_name,
                        c.updated_at,
                        v.title AS working_title,
                        v.summary AS working_summary,
                        v.author_display_name AS working_author_display_name,
                        v.body_blocks_json AS working_body_blocks_json,
                        v.attachments_json AS working_attachments_json
                 FROM pastoral_contents c
                 JOIN pastoral_content_versions v
                   ON v.item_id = c.id AND v.version = c.working_version
                 WHERE c.creator_user_id = ?
                 ORDER BY c.updated_at DESC, c.id ASC`,
              )
              .bind(editor.userId);

        const { results } = await statement.all<EditorHeadWithWorkingRow>();
        return jsonReply({
          capabilities: editor.capabilities,
          items: (results ?? []).map((row) => mapEditorEntry(row, editor)),
        });
      } catch {
        return emptyReply(503);
      }
    }

    if (request.method !== "POST") {
      return emptyReply(405, { Allow: "GET, POST" });
    }

    if (!hasValidSameOrigin(request, true)) return emptyReply(403);
    const editorBefore = await verifyEditor();
    if (editorBefore instanceof Response) return editorBefore;

    const decoded = await readBoundedJson(request);
    if (!decoded.ok) {
      return jsonReply({ error: "Corpo da requisição inválido." }, decoded.status);
    }

    if (
      !decoded.value ||
      typeof decoded.value !== "object" ||
      Array.isArray(decoded.value) ||
      !("draft" in decoded.value)
    ) {
      return jsonReply({ error: "Rascunho obrigatório." }, 400);
    }

    const payload = decoded.value as Record<string, unknown>;
    let expectedRevision: number;
    let draft;
    try {
      expectedRevision =
        payload.expectedRevision === undefined ? 0 : parseRevision(payload.expectedRevision);
      if (expectedRevision !== 0) {
        return jsonReply({ error: "Criação de rascunho exige revisão inicial 0." }, 400);
      }
      draft = parseDraftFields(payload.draft);
    } catch (err) {
      return jsonReply(
        {
          error:
            err instanceof DevotionalValidationError ? err.message : "Entrada editorial inválida.",
        },
        400,
      );
    }

    const editorAfter = await verifyEditor(editorBefore.userId);
    if (editorAfter instanceof Response) return editorAfter;

    const id = crypto.randomUUID();
    const slug = `conteudo-${id}`;
    const timestamp = now().toISOString();
    const bodyBlocksJson = JSON.stringify(draft.bodyBlocks);

    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO pastoral_contents (
               id, slug, kind, creator_user_id, status, revision, working_version,
               created_at, updated_at
             )
             VALUES (?, ?, ?, ?, 'draft', 1, 1, ?, ?)`,
          )
          .bind(id, slug, draft.kind, editorAfter.userId, timestamp, timestamp),
        db
          .prepare(
            `INSERT INTO pastoral_content_versions (
               item_id, version, kind, title, summary, author_display_name,
               body_blocks_json, attachments_json, actor_id, created_at
             )
             VALUES (?, 1, ?, ?, ?, ?, ?, '[]', ?, ?)`,
          )
          .bind(
            id,
            draft.kind,
            draft.title,
            draft.summary,
            draft.authorDisplayName,
            bodyBlocksJson,
            editorAfter.userId,
            timestamp,
          ),
        db
          .prepare(
            `INSERT INTO pastoral_content_events (
               item_id, actor_id, action, from_status, to_status,
               from_revision, to_revision, working_version, published_version, occurred_at
             )
             VALUES (?, ?, 'save_draft', NULL, 'draft', NULL, 1, 1, NULL, ?)`,
          )
          .bind(id, editorAfter.userId, timestamp),
      ]);

      const created = await findEditorItemById(id);
      if (!created) return emptyReply(503);
      return jsonReply(mapEditorDocument(created, editorAfter), 201);
    } catch {
      return emptyReply(503);
    }
  }

  async function handleEditorItem(request: Request, id: string): Promise<Response> {
    if (!isValidUuid(id)) {
      return emptyReply(404);
    }

    if (request.method === "GET") {
      if (!hasValidSameOrigin(request, false)) return emptyReply(403);
      const editor = await verifyEditor();
      if (editor instanceof Response) return editor;

      try {
        const row = await findEditorItemById(id);
        if (!row || !itemPermissions(editor, row.creator_user_id).canEdit) {
          return jsonReply({ error: "Conteúdo indisponível ou sem autorização." }, 403);
        }
        return jsonReply(mapEditorDocument(row, editor));
      } catch {
        return emptyReply(503);
      }
    }

    if (request.method === "PUT") {
      if (!hasValidSameOrigin(request, true)) return emptyReply(403);
      const editorBefore = await verifyEditor();
      if (editorBefore instanceof Response) return editorBefore;

      const decoded = await readBoundedJson(request);
      if (!decoded.ok) {
        return jsonReply({ error: "Corpo da requisição inválido." }, decoded.status);
      }

      if (
        !decoded.value ||
        typeof decoded.value !== "object" ||
        Array.isArray(decoded.value) ||
        !("draft" in decoded.value)
      ) {
        return jsonReply({ error: "Rascunho obrigatório." }, 400);
      }

      const payload = decoded.value as Record<string, unknown>;
      let expectedRevision: number;
      let draft;
      try {
        expectedRevision = parseRevision(payload.expectedRevision, "expectedRevision", 1);
        draft = parseDraftFields(payload.draft);
      } catch (err) {
        return jsonReply(
          {
            error:
              err instanceof DevotionalValidationError
                ? err.message
                : "Entrada editorial inválida.",
          },
          400,
        );
      }

      const existing = await findEditorItemById(id);
      if (!existing || !itemPermissions(editorBefore, existing.creator_user_id).canEdit) {
        return jsonReply({ error: "Conteúdo indisponível ou sem autorização." }, 403);
      }

      if (draft.kind !== existing.kind) {
        return jsonReply({ error: "Não é permitido alterar o tipo após a criação." }, 400);
      }

      if (existing.revision !== expectedRevision) {
        return jsonReply(
          { error: "O conteúdo mudou. Recarregue e compare.", code: "conflict" },
          409,
        );
      }

      const editorAfter = await verifyEditor(editorBefore.userId);
      if (editorAfter instanceof Response) return editorAfter;
      if (!itemPermissions(editorAfter, existing.creator_user_id).canEdit) {
        return jsonReply({ error: "Conteúdo indisponível ou sem autorização." }, 403);
      }

      const nextRevision = expectedRevision + 1;
      const timestamp = now().toISOString();
      const bodyBlocksJson = JSON.stringify(draft.bodyBlocks);

      try {
        const updateStmt = editorAfter.capabilities.canPublish
          ? db
              .prepare(
                `UPDATE pastoral_contents
                 SET revision = ?,
                     working_version = ?,
                     updated_at = ?
                 WHERE id = ?
                   AND revision = ?
                   AND kind = ?`,
              )
              .bind(nextRevision, nextRevision, timestamp, id, expectedRevision, draft.kind)
          : db
              .prepare(
                `UPDATE pastoral_contents
                 SET revision = ?,
                     working_version = ?,
                     updated_at = ?
                 WHERE id = ?
                   AND revision = ?
                   AND kind = ?
                   AND creator_user_id = ?`,
              )
              .bind(
                nextRevision,
                nextRevision,
                timestamp,
                id,
                expectedRevision,
                draft.kind,
                editorAfter.userId,
              );

        // SQLite changes() is scoped to the previous statement in this D1 batch.
        // A stale update writes zero rows, so neither a version nor its event is inserted.
        const results = await db.batch([
          updateStmt,
          db
            .prepare(
              `INSERT INTO pastoral_content_versions (
                 item_id, version, kind, title, summary, author_display_name,
                 body_blocks_json, attachments_json, actor_id, created_at
               )
               SELECT id, revision, kind, ?, ?, ?, ?, '[]', ?, ?
               FROM pastoral_contents
               WHERE id = ? AND revision = ? AND changes() = 1`,
            )
            .bind(
              draft.title,
              draft.summary,
              draft.authorDisplayName,
              bodyBlocksJson,
              editorAfter.userId,
              timestamp,
              id,
              nextRevision,
            ),
          db
            .prepare(
              `INSERT INTO pastoral_content_events (
                 item_id, actor_id, action, from_status, to_status,
                 from_revision, to_revision, working_version, published_version, occurred_at
               )
               SELECT id, ?, 'save_draft', status, status, ?, revision, working_version, published_version, ?
               FROM pastoral_contents
               WHERE id = ? AND revision = ? AND changes() = 1`,
            )
            .bind(editorAfter.userId, expectedRevision, timestamp, id, nextRevision),
        ]);

        if ((results[0]?.meta?.changes ?? 0) !== 1) {
          return jsonReply(
            { error: "O conteúdo mudou. Recarregue e compare.", code: "conflict" },
            409,
          );
        }

        const updated = await findEditorItemById(id);
        if (!updated) return emptyReply(503);
        return jsonReply(mapEditorDocument(updated, editorAfter), 200);
      } catch {
        return emptyReply(503);
      }
    }

    if (request.method !== "POST") {
      return emptyReply(405, { Allow: "GET, PUT, POST" });
    }

    if (!hasValidSameOrigin(request, true)) return emptyReply(403);
    const editorBefore = await verifyEditor();
    if (editorBefore instanceof Response) return editorBefore;

    const decoded = await readBoundedJson(request);
    if (!decoded.ok) {
      return jsonReply({ error: "Corpo da requisição inválido." }, decoded.status);
    }

    if (!decoded.value || typeof decoded.value !== "object" || Array.isArray(decoded.value)) {
      return jsonReply({ error: "Comando editorial inválido." }, 400);
    }

    const payload = decoded.value as Record<string, unknown>;
    const action = payload.action;
    if (action !== "publish" && action !== "withdraw") {
      return jsonReply({ error: "Ação editorial inválida." }, 400);
    }

    let expectedRevision: number;
    try {
      expectedRevision = parseRevision(payload.expectedRevision, "expectedRevision", 1);
    } catch (err) {
      return jsonReply(
        {
          error:
            err instanceof DevotionalValidationError ? err.message : "Revisão esperada inválida.",
        },
        400,
      );
    }

    if (
      (action === "publish" && !editorBefore.capabilities.canPublish) ||
      (action === "withdraw" && !editorBefore.capabilities.canWithdraw)
    ) {
      return jsonReply(
        { error: "Apenas pastores ou administradores podem publicar ou retirar." },
        403,
      );
    }

    const existing = await findEditorItemById(id);
    if (!existing) {
      return jsonReply({ error: "Conteúdo indisponível ou sem autorização." }, 403);
    }

    if (existing.revision !== expectedRevision) {
      return jsonReply({ error: "O conteúdo mudou. Recarregue e compare.", code: "conflict" }, 409);
    }

    if (action === "publish") {
      if (existing.working_attachments_json !== "[]") {
        return jsonReply({ error: "Esta etapa aceita somente conteúdo textual, sem anexos." }, 400);
      }
      let blocks: ContentBlock[];
      try {
        blocks = parseStoredBlocks(existing.working_body_blocks_json);
      } catch {
        return jsonReply({ error: "Conteúdo do rascunho inválido." }, 400);
      }
      if (!hasBodyText(blocks)) {
        return jsonReply({ error: "Escreva o texto completo antes de publicar." }, 400);
      }
      if (
        existing.status === "published" &&
        existing.published_version === existing.working_version
      ) {
        return jsonReply(
          { error: "Esta versão já está publicada.", code: "already_published" },
          409,
        );
      }
    } else {
      if (existing.status !== "published" || existing.published_version === null) {
        return jsonReply({ error: "O conteúdo não está publicado.", code: "not_published" }, 409);
      }
    }

    // Revalida sessão, papel e TOTP imediatamente antes da escrita atômica.
    const editorAfter = await verifyEditor(editorBefore.userId);
    if (editorAfter instanceof Response) return editorAfter;
    if (
      (action === "publish" && !editorAfter.capabilities.canPublish) ||
      (action === "withdraw" && !editorAfter.capabilities.canWithdraw)
    ) {
      return jsonReply(
        { error: "Apenas pastores ou administradores podem publicar ou retirar." },
        403,
      );
    }

    const nextRevision = expectedRevision + 1;
    const timestamp = now().toISOString();

    if (action === "publish") {
      try {
        const results = await db.batch([
          db
            .prepare(
              `UPDATE pastoral_contents
               SET status = 'published',
                   revision = ?,
                   published_version = working_version,
                   publication_revision = ?,
                   published_at = ?,
                   published_by = ?,
                   published_title = (
                     SELECT title FROM pastoral_content_versions
                     WHERE item_id = pastoral_contents.id AND version = pastoral_contents.working_version
                   ),
                   published_summary = (
                     SELECT summary FROM pastoral_content_versions
                     WHERE item_id = pastoral_contents.id AND version = pastoral_contents.working_version
                   ),
                   published_author_display_name = (
                     SELECT author_display_name FROM pastoral_content_versions
                     WHERE item_id = pastoral_contents.id AND version = pastoral_contents.working_version
                   ),
                   published_body_blocks_json = (
                     SELECT body_blocks_json FROM pastoral_content_versions
                     WHERE item_id = pastoral_contents.id AND version = pastoral_contents.working_version
                   ),
                   published_attachments_json = '[]',
                   updated_at = ?
               WHERE id = ?
                 AND revision = ?
                 AND (status <> 'published' OR published_version IS NULL OR published_version <> working_version)`,
            )
            .bind(
              nextRevision,
              nextRevision,
              timestamp,
              editorAfter.userId,
              timestamp,
              id,
              expectedRevision,
            ),
          db
            .prepare(
              `INSERT INTO pastoral_content_events (
                 item_id, actor_id, action, from_status, to_status,
                 from_revision, to_revision, working_version, published_version, occurred_at
               )
               SELECT id, ?, 'publish', ?, 'published', ?, revision, working_version, published_version, ?
               FROM pastoral_contents
               WHERE id = ? AND revision = ? AND status = 'published' AND changes() = 1`,
            )
            .bind(
              editorAfter.userId,
              existing.status,
              expectedRevision,
              timestamp,
              id,
              nextRevision,
            ),
        ]);

        if ((results[0]?.meta?.changes ?? 0) !== 1) {
          return jsonReply(
            { error: "O conteúdo mudou. Recarregue e compare.", code: "conflict" },
            409,
          );
        }

        const published = await findEditorItemById(id);
        if (!published) return emptyReply(503);
        return jsonReply(mapEditorDocument(published, editorAfter), 200);
      } catch {
        return emptyReply(503);
      }
    }

    // Withdraw: limpa todo snapshot público e mantém rascunho privado intacto.
    try {
      const results = await db.batch([
        db
          .prepare(
            `UPDATE pastoral_contents
             SET status = 'withdrawn',
                 revision = ?,
                 published_version = NULL,
                 publication_revision = NULL,
                 published_at = NULL,
                 published_by = NULL,
                 published_title = NULL,
                 published_summary = NULL,
                 published_author_display_name = NULL,
                 published_body_blocks_json = NULL,
                 published_attachments_json = NULL,
                 updated_at = ?
             WHERE id = ?
               AND revision = ?
               AND status = 'published'`,
          )
          .bind(nextRevision, timestamp, id, expectedRevision),
        db
          .prepare(
            `INSERT INTO pastoral_content_events (
               item_id, actor_id, action, from_status, to_status,
               from_revision, to_revision, working_version, published_version, occurred_at
             )
             SELECT id, ?, 'withdraw', 'published', 'withdrawn', ?, revision, working_version, NULL, ?
             FROM pastoral_contents
             WHERE id = ? AND revision = ? AND status = 'withdrawn' AND changes() = 1`,
          )
          .bind(editorAfter.userId, expectedRevision, timestamp, id, nextRevision),
      ]);

      if ((results[0]?.meta?.changes ?? 0) !== 1) {
        return jsonReply(
          { error: "O conteúdo mudou. Recarregue e compare.", code: "conflict" },
          409,
        );
      }

      const withdrawn = await findEditorItemById(id);
      if (!withdrawn) return emptyReply(503);
      return jsonReply(mapEditorDocument(withdrawn, editorAfter), 200);
    } catch {
      return emptyReply(503);
    }
  }

  return {
    readPublicLibrary,
    readPublicArticle,
    handlePublicLibrary,
    handlePublicArticle,
    handleEditorAccess,
    handleEditorCollection,
    handleEditorItem,
  };
}
