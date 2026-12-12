/**
 * Contrato e validação de Devocionais e Estudos pastorais (IPCC-0026).
 * Espelha limites, regexes e regras de segurança de @cms/validation e 0024/0038.
 * Primeira fatia estritamente textual (gancho `attachments: []` preservado para mídia futura).
 */

export type PastoralKind = "editorial" | "devocional" | "estudo";

export type ContentBlock =
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "heading"; level: 2 | 3; text: string }
  | { id: string; type: "list"; ordered: boolean; items: string[] }
  | { id: string; type: "link"; text: string; href: string };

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

export const PASTORAL_KIND_LABELS: Record<PastoralKind, string> = {
  editorial: "Editorial",
  devocional: "Devocional",
  estudo: "Estudo",
};

export const DEVOTIONAL_LIMITS = Object.freeze({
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
