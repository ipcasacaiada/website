/**
 * Contrato e validação de Devocionais e Estudos pastorais (IPCC-0026).
 * Espelha limites, regexes e regras de segurança de @cms/validation e 0024/0038.
 * Primeira fatia estritamente textual (gancho `attachments: []` preservado para mídia futura).
 */

export type PastoralKind = "editorial" | "devocional" | "estudo";
export type PastoralStatus = "draft" | "published" | "withdrawn";

export type ContentBlock =
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "heading"; level: 2 | 3; text: string }
  | { id: string; type: "list"; ordered: boolean; items: string[] }
  | { id: string; type: "link"; text: string; href: string };

export interface DevotionalPermissions {
  canEdit: boolean;
  canPublish: boolean;
  canWithdraw: boolean;
}

export interface DevotionalDraftFields {
  kind: PastoralKind;
  title: string;
  summary: string;
  authorDisplayName: string;
  bodyBlocks: ContentBlock[];
  /** Gancho estrutural para mídia futura; esta fatia aceita apenas lista vazia. */
  attachments: readonly [];
}

export interface PublicDevotionalSummary {
  id: string;
  slug: string;
  kind: PastoralKind;
  title: string;
  summary: string;
  authorDisplayName: string;
  publishedAt: string;
}

export interface PublicDevotionalDocument extends PublicDevotionalSummary {
  publicationRevision: number;
  bodyBlocks: ContentBlock[];
  attachments: readonly [];
}

export interface EditorDevotionalEntry {
  id: string;
  slug: string;
  kind: PastoralKind;
  status: PastoralStatus;
  revision: number;
  workingVersion: number;
  publishedVersion: number | null;
  publicationRevision: number | null;
  publishedAt: string | null;
  updatedAt: string;
  title: string;
  summary: string;
  authorDisplayName: string;
  hasUnpublishedChanges: boolean;
  permissions: DevotionalPermissions;
}

export interface EditorDevotionalDocument {
  id: string;
  slug: string;
  kind: PastoralKind;
  status: PastoralStatus;
  revision: number;
  workingVersion: number;
  publishedVersion: number | null;
  publicationRevision: number | null;
  publishedAt: string | null;
  updatedAt: string;
  hasUnpublishedChanges: boolean;
  draft: DevotionalDraftFields;
  publishedSnapshot: {
    title: string;
    summary: string;
    authorDisplayName: string;
    publishedAt: string;
    publicationRevision: number;
  } | null;
  permissions: DevotionalPermissions;
}

export const PASTORAL_KINDS: readonly PastoralKind[] = ["devocional", "estudo", "editorial"];

export const PASTORAL_KIND_LABELS: Record<PastoralKind, string> = {
  editorial: "Editorial",
  devocional: "Devocional",
  estudo: "Estudo",
};

export const PASTORAL_STATUS_LABELS: Record<PastoralStatus, string> = {
  draft: "Rascunho",
  published: "Publicado",
  withdrawn: "Retirado",
};

export const DEVOTIONAL_LIMITS = Object.freeze({
  title: 180,
  summary: 600,
  author: 120,
  blocks: 200,
  listItems: 100,
  blockText: 10_000,
  bodyCharacters: 200_000,
  url: 2048,
  maxRequestBodyBytes: 512 * 1024,
});

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export const PUBLIC_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,119}$/u;

export const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const TIMESTAMP_PATTERN =
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/;

export const PORTUGUESE_MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

export class DevotionalValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DevotionalValidationError";
  }
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function isValidSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_PATTERN.exec(value)?.[0] === value;
}

export function isPastoralKind(value: unknown): value is PastoralKind {
  return value === "editorial" || value === "devocional" || value === "estudo";
}

function invalid(message: string): never {
  throw new DevotionalValidationError(message);
}

function plainObject(
  value: unknown,
  allowedKeys: readonly string[],
  label: string,
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    invalid(`Campo inválido: ${label}.`);
  }
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    invalid(`Campo inválido: ${label}.`);
  }
  if (Reflect.ownKeys(value).some((key) => typeof key !== "string" || !allowedKeys.includes(key))) {
    invalid(`Campo inválido: ${label}.`);
  }
  if (Object.values(Object.getOwnPropertyDescriptors(value)).some((d) => d.get || d.set)) {
    invalid(`Campo inválido: ${label}.`);
  }
  return value as Record<string, unknown>;
}

function parseControlledText(
  value: unknown,
  max: number,
  field: string,
  required = false,
  trim = false,
): string {
  if (typeof value !== "string" || value.length > max) {
    invalid(`Campo inválido: ${field}.`);
  }
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code === 127 || (code < 32 && code !== 9 && code !== 10 && code !== 13)) {
      invalid(`Campo inválido: ${field}.`);
    }
  }
  const result = trim ? value.trim() : value;
  if (required && !result.trim()) {
    invalid(`Campo obrigatório: ${field}.`);
  }
  return result;
}

export function parseRevision(value: unknown, field = "expectedRevision", minimum = 0): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) {
    invalid(`Campo inválido: ${field}.`);
  }
  return value;
}

/** Allowlist conservadora espelhada de @cms/validation e 0024: HTTPS absoluto ou caminho interno iniciado por uma '/'. */
export function parseSafeUrl(value: unknown): string {
  const url = parseControlledText(value, DEVOTIONAL_LIMITS.url, "href", true, false);
  if (url !== url.trim() || /[\s\\<>"'`]/u.test(url)) {
    invalid("Endereço de link inválido.");
  }
  if (/%(?:0[0-9a-f]|1[0-9a-f]|7f|25|2f|5c|3a)/iu.test(url)) {
    invalid("Endereço de link inválido.");
  }
  if (url.startsWith("/") && !url.startsWith("//")) {
    const parsed = new URL(url, "https://cms.invalid");
    if (parsed.origin !== "https://cms.invalid") {
      invalid("Endereço de link inválido.");
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  }
  if (!url.startsWith("https://")) {
    invalid("Use HTTPS ou um caminho interno seguro iniciado por /.");
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
      invalid("Endereço de link inválido.");
    }
    if (parsed.port && Number(parsed.port) > 65535) {
      invalid("Endereço de link inválido.");
    }
    return parsed.href;
  } catch {
    invalid("Endereço de link inválido.");
  }
}

export function safeTextLink(value: string): string | null {
  try {
    return parseSafeUrl(value);
  } catch {
    return null;
  }
}

function denseArray(value: unknown, max: number, field: string): unknown[] {
  if (!Array.isArray(value) || value.length > max) {
    invalid(`Campo inválido: ${field}.`);
  }
  if (Object.keys(value).length !== value.length) {
    invalid(`Campo inválido: ${field}.`);
  }
  return value;
}

export function parseBodyBlocks(value: unknown): ContentBlock[] {
  let characters = 0;
  const ids = new Set<string>();
  const count = (textValue: string) => {
    characters += textValue.length;
    if (characters > DEVOTIONAL_LIMITS.bodyCharacters) {
      invalid("O texto excede o limite permitido.");
    }
    return textValue;
  };

  return denseArray(value, DEVOTIONAL_LIMITS.blocks, "bodyBlocks").map((entry) => {
    const block = plainObject(
      entry,
      ["id", "type", "text", "level", "ordered", "items", "href"],
      "block",
    );
    if (!isValidUuid(block.id)) {
      invalid("Identificador de trecho inválido.");
    }
    if (ids.has(block.id)) {
      invalid("Identificador de trecho duplicado.");
    }
    ids.add(block.id);

    if (block.type === "paragraph") {
      if ("level" in block || "ordered" in block || "items" in block || "href" in block) {
        invalid("Bloco de parágrafo inválido.");
      }
      return {
        id: block.id,
        type: "paragraph",
        text: count(parseControlledText(block.text, DEVOTIONAL_LIMITS.blockText, "block.text")),
      };
    }

    if (block.type === "heading") {
      if ("ordered" in block || "items" in block || "href" in block) {
        invalid("Bloco de subtítulo inválido.");
      }
      if (block.level !== 2 && block.level !== 3) {
        invalid("Nível de subtítulo inválido.");
      }
      return {
        id: block.id,
        type: "heading",
        level: block.level,
        text: count(parseControlledText(block.text, DEVOTIONAL_LIMITS.blockText, "block.text")),
      };
    }

    if (block.type === "list") {
      if (
        "text" in block ||
        "level" in block ||
        "href" in block ||
        typeof block.ordered !== "boolean"
      ) {
        invalid("Bloco de lista inválido.");
      }
      return {
        id: block.id,
        type: "list",
        ordered: block.ordered,
        items: denseArray(block.items, DEVOTIONAL_LIMITS.listItems, "items").map((item) =>
          count(parseControlledText(item, DEVOTIONAL_LIMITS.blockText, "list.item")),
        ),
      };
    }

    if (block.type === "link") {
      if ("level" in block || "ordered" in block || "items" in block) {
        invalid("Bloco de link inválido.");
      }
      return {
        id: block.id,
        type: "link",
        text: count(
          parseControlledText(block.text, DEVOTIONAL_LIMITS.blockText, "link.text", true, false),
        ),
        href: count(parseSafeUrl(block.href)),
      };
    }

    invalid("Tipo de trecho inválido.");
  });
}

export function parseDraftFields(input: unknown): DevotionalDraftFields {
  const raw = plainObject(
    input,
    ["kind", "title", "summary", "authorDisplayName", "bodyBlocks", "attachments"],
    "draft",
  );
  if (!isPastoralKind(raw.kind)) {
    invalid("Tipo de publicação pastoral inválido.");
  }
  if (raw.attachments !== undefined) {
    if (!Array.isArray(raw.attachments) || raw.attachments.length !== 0) {
      invalid("Esta etapa aceita somente conteúdo textual, sem anexos.");
    }
  }
  return {
    kind: raw.kind,
    title: parseControlledText(raw.title, DEVOTIONAL_LIMITS.title, "title", true, true),
    summary: parseControlledText(raw.summary, DEVOTIONAL_LIMITS.summary, "summary", false, true),
    authorDisplayName: parseControlledText(
      raw.authorDisplayName,
      DEVOTIONAL_LIMITS.author,
      "authorDisplayName",
      true,
      true,
    ),
    bodyBlocks: parseBodyBlocks(raw.bodyBlocks),
    attachments: [],
  };
}

export function hasBodyText(blocks: readonly ContentBlock[]): boolean {
  return blocks.some((block) =>
    block.type === "list"
      ? block.items.some((item) => item.trim().length > 0)
      : block.text.trim().length > 0,
  );
}

export function newEmptyDraft(kind: PastoralKind = "devocional"): DevotionalDraftFields {
  return {
    kind,
    title: "",
    summary: "",
    authorDisplayName: "",
    bodyBlocks: [{ id: crypto.randomUUID(), type: "paragraph", text: "" }],
    attachments: [],
  };
}

export function validateDraftForEditor(draft: DevotionalDraftFields): string[] {
  const issues: string[] = [];
  if (!draft.title.trim()) {
    issues.push("Informe o título antes de salvar.");
  } else if (draft.title.length > DEVOTIONAL_LIMITS.title) {
    issues.push(`O título pode ter até ${DEVOTIONAL_LIMITS.title} caracteres.`);
  }
  if (!draft.authorDisplayName.trim()) {
    issues.push("Informe a autoria exibida antes de salvar.");
  } else if (draft.authorDisplayName.length > DEVOTIONAL_LIMITS.author) {
    issues.push(`A autoria pode ter até ${DEVOTIONAL_LIMITS.author} caracteres.`);
  }
  if (!draft.summary.trim()) {
    issues.push("Informe o resumo antes de salvar.");
  } else if (draft.summary.length > DEVOTIONAL_LIMITS.summary) {
    issues.push(`O resumo pode ter até ${DEVOTIONAL_LIMITS.summary} caracteres.`);
  }
  if (!hasBodyText(draft.bodyBlocks)) {
    issues.push("Escreva o texto completo antes de salvar.");
  }
  draft.bodyBlocks.forEach((block, index) => {
    if (block.type === "link") {
      if (!block.text.trim()) {
        issues.push(`Informe o texto do link no trecho ${index + 1}.`);
      }
      if (!safeTextLink(block.href)) {
        issues.push(
          `Confira o endereço do link no trecho ${index + 1}: use HTTPS ou um caminho interno seguro iniciado por /.`,
        );
      }
    }
  });
  return issues;
}

export function formatRecifeDate(value: string | null): string {
  if (!value) return "Ainda não publicado";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Recife",
  }).format(new Date(value));
}

export function extractRecifeMonthKey(isoTimestamp: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    timeZone: "America/Recife",
  }).formatToParts(new Date(isoTimestamp));
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  return `${year}-${month}`;
}

export function formatPeriodLabel(monthKey: string): string {
  const monthIndex = Number(monthKey.slice(5, 7)) - 1;
  const year = monthKey.slice(0, 4);
  return `${PORTUGUESE_MONTHS[monthIndex]} de ${year}`;
}

export function editorialGateCode(body: unknown): "mfa_required" | "misconfigured" | null {
  if (typeof body !== "object" || body === null || !("code" in body)) return null;
  const code = (body as { code: unknown }).code;
  return code === "mfa_required" || code === "misconfigured" ? code : null;
}
