import { z } from "zod";

export type BulletinState = "draft" | "current" | "archived" | "withdrawn";

export interface Bulletin {
  id: string;
  file_id: string;
  edition_date: string;
  alternative: string;
  state: BulletinState;
}

export interface EditorBulletin extends Bulletin {
  revision: number;
  bytes: number;
  sha256: string;
}

const editorialGate = z.object({ code: z.enum(["mfa_required", "misconfigured"]) });

export function editorialGateCode(body: unknown) {
  const result = editorialGate.safeParse(body);
  return result.success ? result.data.code : null;
}

export const publicBulletinList = z.array(
  z.object({
    id: z.string().uuid(),
    file_id: z.string().uuid(),
    edition_date: z.string().date(),
    alternative: z.string(),
    state: z.enum(["current", "archived"]),
  }),
);

export const editorBulletinList = z.array(
  z.object({
    id: z.string().uuid(),
    file_id: z.string().uuid(),
    edition_date: z.string().date(),
    alternative: z.string(),
    state: z.enum(["draft", "current", "archived", "withdrawn"]),
    revision: z.number().int().positive(),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  }),
);

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_OUTPUT_PDF_BYTES = 4 * 1024 * 1024;
export const MAX_REQUEST_BODY_BYTES = 8 * 1024 * 1024;
export const MAX_PAGES = 32;
export const MAX_ALTERNATIVE_LENGTH = 20_000;
export const MAX_RASTER_EDGE_PX = 1600;
export const MAX_PAGE_PT = 14_400;
export const MAX_TOTAL_PIXELS = 24_000_000;

export const RASTER_FORMAT_DEFLATE_V1 = "rgb-deflate-v1" as const;
export const RASTER_FORMAT_RAW_V1 = "rgb-raw-v1" as const;

export const rasterManifestSchema = z.object({
  format: z.enum([RASTER_FORMAT_DEFLATE_V1, RASTER_FORMAT_RAW_V1]),
  pages: z
    .array(
      z.object({
        width: z.number().int().min(1).max(MAX_RASTER_EDGE_PX),
        height: z.number().int().min(1).max(MAX_RASTER_EDGE_PX),
        pageWidthPt: z.number().finite().min(1).max(MAX_PAGE_PT),
        pageHeightPt: z.number().finite().min(1).max(MAX_PAGE_PT),
      }),
    )
    .min(1)
    .max(MAX_PAGES),
});

export type RasterManifest = z.infer<typeof rasterManifestSchema>;

export const maxUpload = MAX_UPLOAD_BYTES;

export const fileUrl = (
  edition: Pick<Bulletin, "id" | "file_id">,
  disposition: "inline" | "download",
) => `/cms-files/${edition.id}/${edition.file_id}/published/1/${disposition}`;

export const editionMatchToken = (edition: Pick<EditorBulletin, "state" | "revision">) =>
  `${edition.state}:${edition.revision}`;

export function parseMatchToken(
  header: string | null,
): { state: BulletinState; revision: number } | null {
  if (!header) return null;
  const trimmed = header.trim().replace(/^"(.*)"$/, "$1");
  const match = /^(draft|current|archived|withdrawn):([1-9]\d{0,9})$/.exec(trimmed);
  if (!match) return null;
  const revision = Number(match[2]);
  if (!Number.isSafeInteger(revision) || revision < 1) return null;
  return { state: match[1] as BulletinState, revision };
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
  );
}
