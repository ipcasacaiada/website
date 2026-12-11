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
  isValidSlug,
  parseBodyBlocks,
  type PastoralKind,
  type PublicDevotionalDocument,
  type PublicDevotionalSummary,
} from "./model";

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

export function createDevotionalService({ db }: { db: D1Database }) {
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
      const bodyBlocks = parseBodyBlocks(JSON.parse(row.body_blocks_json));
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

  return { readPublicLibrary, readPublicArticle, handlePublicLibrary, handlePublicArticle };
}
